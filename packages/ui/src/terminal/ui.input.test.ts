import { PassThrough, Writable } from 'node:stream';
import { alternateBuffer, cursor, mouseTracking, settings } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { createUI } from './ui.ts';
import type { HTMLInputElement, KeyboardEvent } from '../dom.ts';

const restore = Buffer.from(
	settings(cursor(false), alternateBuffer(), mouseTracking()).revert,
).toString('utf8');

describe('UI keyboard input', () => {
	it('types into the focused input', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const input = ui.document.createElement('input') as HTMLInputElement;
		ui.document.body!.appendChild(input);
		input.focus();

		ui.terminal.type('hi!');
		ui.terminal.press('Backspace');

		await expect.poll(() => input.value).toBe('hi');
	});

	it('edits the focused input with readline keys', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const input = ui.document.createElement('input') as HTMLInputElement;
		ui.document.body!.appendChild(input);
		input.focus();

		ui.terminal.type('rm -rf build');
		ui.terminal.press('Ctrl+W');
		ui.terminal.type('dist');
		ui.terminal.press('Ctrl+A');
		ui.terminal.type('$ ');

		await expect.poll(() => input.value).toBe('$ rm -rf dist');
	});

	it('moves focus with Tab and Shift+Tab', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const first = ui.document.createElement('button');
		const second = ui.document.createElement('button');
		ui.document.body!.append(first, second);

		ui.terminal.press('Tab');
		await expect.poll(() => ui.document.activeElement).toBe(first);
		ui.terminal.press('Tab');
		await expect.poll(() => ui.document.activeElement).toBe(second);
		ui.terminal.press('Shift+Tab');
		await expect.poll(() => ui.document.activeElement).toBe(first);
	});

	it('dispatches trusted keydown and keyup pairs', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const received: string[] = [];
		for (const type of ['keydown', 'keyup']) {
			ui.document.body!.addEventListener(type, (event) => {
				const key = event as KeyboardEvent;
				received.push(`${key.type}:${key.key}:${key.code}:${key.isTrusted}`);
			});
		}

		ui.terminal.press('ArrowUp');

		await expect
			.poll(() => received)
			.toEqual(['keydown:ArrowUp:ArrowUp:true', 'keyup:ArrowUp:ArrowUp:true']);
	});

	it('ends main on Ctrl+C and restores the terminal', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();

		io.input.write('\x03');
		await running;

		expect(controller.signal.aborted).toBe(false);
		expect(io.writes.at(-1)).toBe(restore);
		expect(io.input.listenerCount('data')).toBe(0);
		await expect(ui.main()).resolves.toBeUndefined();
	});

	it('keeps running when a listener cancels Ctrl+C', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const canceled: string[] = [];
		ui.document.body!.addEventListener('keydown', (event) => {
			const key = event as KeyboardEvent;
			if (key.ctrlKey && key.key === 'c') {
				canceled.push(key.key);
				event.preventDefault();
			}
		});
		const running = ui.main();
		let settled = false;
		void running.then(() => {
			settled = true;
		});

		io.input.write('\x03');
		await expect.poll(() => canceled).toEqual(['c']);
		await new Promise((resolve) => setImmediate(resolve));
		expect(settled).toBe(false);

		controller.abort();
		await running;
	});

	it('does not read input before main', async () => {
		using io = setup();
		const controller = new AbortController();
		await createUI({ ...io, signal: controller.signal });
		expect(io.input.listenerCount('data')).toBe(0);
		controller.abort();
	});
});

interface TestIO extends Disposable {
	input: PassThrough;
	output: Writable;
	width: number;
	height: number;
	writes: string[];
}

function setup(): TestIO {
	const writes: string[] = [];
	const input = new PassThrough();
	const output = new Writable({
		write(bytes: Buffer, _encoding, complete) {
			writes.push(bytes.toString('utf8'));
			complete();
		},
	});
	return {
		input,
		output,
		width: 20,
		height: 2,
		writes,
		[Symbol.dispose]() {
			input.destroy();
			output.destroy();
		},
	};
}
