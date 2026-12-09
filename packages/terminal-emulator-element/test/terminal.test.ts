import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type JSHandle, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { BombshellTerminalEmulator } from '../src/index.ts';

let server: ViteDevServer;
let browser: Browser;
let page: Page;

beforeAll(async () => {
	server = await createServer({
		root: fileURLToPath(new URL('..', import.meta.url)),
		configFile: false,
		logLevel: 'error',
		server: { host: '127.0.0.1', port: 0 },
	});
	await server.listen();
	browser = await chromium.launch();
});

beforeEach(async () => {
	page = await browser.newPage();
	await page.goto(new URL('test/index.html', server.resolvedUrls!.local[0]).href);
});

afterEach(async () => {
	await page?.close();
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
});

async function openTerminal(): Promise<void> {
	await page.addScriptTag({ type: 'module', url: new URL('../src/define.ts', page.url()).href });
	await page.locator('#term').evaluate((term: BombshellTerminalEmulator) => term.ready);
}

it('registers and upgrades existing markup only when the define entry runs', async () => {
	const registration = await page.evaluate(`(async () => {
		const tag = 'bombshell-terminal-emulator';
		const host = document.querySelector(tag);
		const { BombshellTerminalEmulator } = await import('../src/index.ts');
		const unregistered = customElements.get(tag) === undefined;

		await import('../src/define.ts');
		const registered = customElements.get(tag) === BombshellTerminalEmulator;
		const upgraded = host instanceof BombshellTerminalEmulator;

		await import('../src/define.ts?demo=tty');
		const secondDemo = await import('../src/index.ts?demo=tty');
		const retained = customElements.get(tag) === BombshellTerminalEmulator &&
			secondDemo.BombshellTerminalEmulator === BombshellTerminalEmulator;
		return { unregistered, registered, upgraded, retained };
	})()`);
	expect(registration).toEqual({
		unregistered: true,
		registered: true,
		upgraded: true,
		retained: true,
	});
});

it('paints ANSI output across callback and writable stream writes', async () => {
	await openTerminal();
	const host = page.locator('#term');
	await host.evaluate(async (term: BombshellTerminalEmulator) => {
		await new Promise<void>((resolve, reject) => {
			term.write('\x1b[48;2;17;', (error) => (error ? reject(error) : resolve()));
		});
		const writer = term.writable.getWriter();
		await writer.write(new TextEncoder().encode('83;171m \x1b[0m'));
		writer.releaseLock();
	});
	await expect
		.poll(() =>
			host
				.locator('canvas')
				.evaluate((canvas: HTMLCanvasElement) =>
					Array.from(canvas.getContext('2d')!.getImageData(1, 1, 1, 1).data),
				),
		)
		.toEqual([17, 83, 171, 255]);
});

it('announces the fitted grid when the CSS box or inherited font size changes', async () => {
	await openTerminal();
	const host = page.locator('#term');
	const initial = await host.evaluate((term: BombshellTerminalEmulator) => ({
		cols: term.cols,
		rows: term.rows,
	}));
	expect(initial.cols).toBeGreaterThan(0);
	expect(initial.rows).toBeGreaterThan(0);

	type ResizeResult = { cols: number; rows: number; matches: boolean };
	const changeSize = (
		property: 'width' | 'height' | 'fontSize',
		value: string,
	): Promise<ResizeResult> =>
		host.evaluate(
			(term: BombshellTerminalEmulator, [name, size]) => {
				const resized = new Promise<ResizeResult>((resolve) => {
					term.addEventListener(
						'resize',
						({ detail: { cols, rows } }) => {
							resolve({ cols, rows, matches: cols === term.cols && rows === term.rows });
						},
						{ once: true },
					);
				});
				const target = name === 'fontSize' ? document.body : term;
				target.style[name] = size;
				return resized;
			},
			[property, value] as const,
		);

	const wider = await changeSize('width', '720px');
	expect(wider.matches).toBe(true);
	expect(wider.cols).toBeGreaterThan(initial.cols);
	expect(wider.rows).toBe(initial.rows);

	const taller = await changeSize('height', '360px');
	expect(taller.matches).toBe(true);
	expect(taller.cols).toBe(wider.cols);
	expect(taller.rows).toBeGreaterThan(wider.rows);

	const largerFont = await changeSize('fontSize', '32px');
	expect(largerFont.matches).toBe(true);
	expect(largerFont.cols).toBeLessThan(taller.cols);
	expect(largerFont.rows).toBeLessThan(taller.rows);
});

it('delivers keys and escape sequences to the focused terminal input', async () => {
	await openTerminal();
	await page.locator('#term').focus();
	await page.evaluate(async () => {
		const other = document.createElement('bombshell-terminal-emulator');
		other.id = 'other';
		document.body.append(other);
		await other.ready;
	});
	expect(await page.evaluate(() => document.activeElement?.id)).toBe('term');
	type InputReader = JSHandle<ReadableStreamDefaultReader<Uint8Array>>;
	const getReader = (id: string): Promise<InputReader> =>
		page.locator(id).evaluateHandle((term: BombshellTerminalEmulator) => term.input.getReader());
	const first = await getReader('#term');
	const second = await getReader('#other');
	await page.locator('#other').focus();
	await page.keyboard.press('z');
	await page.locator('#term').focus();
	await page.keyboard.press('x');
	await page.keyboard.press('ArrowUp');

	const readInput = (handle: InputReader, length: number): Promise<string> =>
		handle.evaluate(async (reader, count) => {
			const decoder = new TextDecoder();
			let input = '';
			while (input.length < count) {
				const { value, done } = await reader.read();
				if (done) break;
				input += decoder.decode(value);
			}
			reader.releaseLock();
			return input;
		}, length);

	expect(await readInput(first, 4)).toBe('x\x1b[A');
	expect(await readInput(second, 1)).toBe('z');
});

it('reports InvalidStateError through each public API after removal', async () => {
	await openTerminal();
	const errors = await page.locator('#term').evaluate(async (term: BombshellTerminalEmulator) => {
		term.remove();
		const errorName = (error: unknown): string | undefined =>
			error instanceof DOMException ? error.name : undefined;
		const streamError = (property: 'input' | 'writable'): string | undefined => {
			try {
				void term[property];
			} catch (error) {
				return errorName(error);
			}
		};
		return {
			input: streamError('input'),
			writable: streamError('writable'),
			ready: await term.ready.catch(errorName),
			write: await term.write('bytes').catch(errorName),
			callback: await new Promise((resolve) =>
				term.write('bytes', (error) => resolve(errorName(error))),
			),
		};
	});
	expect(errors).toEqual({
		input: 'InvalidStateError',
		writable: 'InvalidStateError',
		ready: 'InvalidStateError',
		write: 'InvalidStateError',
		callback: 'InvalidStateError',
	});
});

it('shuts down old streams and opens a fresh terminal after reconnection', async () => {
	await openTerminal();
	const result = await page.locator('#term').evaluate(async (term: BombshellTerminalEmulator) => {
		const reader = term.input.getReader();
		const oldWriter = term.writable.getWriter();
		const ended = reader.read().then(
			({ done }) => done,
			() => true,
		);
		term.remove();
		document.body.append(term);
		await term.ready;
		const staleWrite = await oldWriter.write('old').then(
			() => true,
			() => false,
		);
		await term.write('new');
		const inputEnded = await ended;
		oldWriter.releaseLock();
		reader.releaseLock();
		return { inputEnded, staleWrite };
	});
	expect(result).toEqual({ inputEnded: true, staleWrite: false });
	expect(await page.locator('#term canvas').count()).toBe(1);
});
