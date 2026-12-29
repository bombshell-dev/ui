import { PassThrough, Writable } from 'node:stream';
import { detectTerminal } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createUI } from './ui.ts';

const probe = Buffer.from((await detectTerminal()).probe).toString('latin1');
const beginSync = '\x1b[?2026h';

describe('UI capability probes', () => {
	it('writes the terminal probe after applying terminal settings', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		await expect.poll(() => io.writes).toContain(probe);
		expect(io.writes.indexOf(probe)).toBe(1);
		controller.abort();
		await running;
	});

	it('does not probe an input that is not a TTY', async () => {
		using io = setup();
		io.input.isTTY = false;
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('ready'));
		await expect.poll(() => io.writes.join('')).toContain('ready');
		expect(io.writes).not.toContain(probe);
		controller.abort();
		await running;
	});

	it('reads an immediate probe reply from an already flowing input stream', async () => {
		using io = setup((chunk, input) => {
			if (chunk === probe) {
				input.write('\x1b[?2026;2$y');
			}
		});
		io.input.resume();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();

		try {
			await expect.poll(() => io.writes).toContain(probe);
			ui.document.documentElement!.appendChild(ui.document.createTextNode('ready'));

			await expect.poll(() => io.writes.at(-1)).toContain('ready');
			expect(io.writes.at(-1)!.startsWith(beginSync)).toBe(true);
			expect(ui.main()).toBe(running);
			expect(io.writes.filter((chunk) => chunk === probe)).toHaveLength(1);
		} finally {
			controller.abort();
			await running;
		}
	});

	it.each([
		['the background color', '\x1b]11;rgb:1111/2222/3333\x07'],
		['the color depth', '\x1bP1+r524742=382F382F38\x1b\\'],
	])('renders again when the terminal reports %s', async (_name, reply) => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));
		await expect.poll(() => io.writes.join('')).toContain('one');
		const frames = io.writes.length;

		io.input.write(reply);

		await expect.poll(() => io.writes.length).toBeGreaterThan(frames);
		controller.abort();
		await running;
	});

	it('repaints once for back-to-back probe replies, at the fence', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));
		await expect.poll(() => io.writes.join('')).toContain('one');
		const frames = io.writes.length;

		for (const reply of [
			'\x1b]10;rgb:eeee/eeee/eeee\x07',
			'\x1b]11;rgb:1111/2222/3333\x07',
			'\x1bP1+r524742=382F382F38\x1b\\',
		]) {
			io.input.write(reply);
			await new Promise((resolve) => setTimeout(resolve, 10));
		}
		expect(io.writes).toHaveLength(frames);

		io.input.write('\x1b[?62;22c');

		await expect.poll(() => io.writes.length).toBe(frames + 1);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(io.writes).toHaveLength(frames + 1);
		controller.abort();
		await running;
	});

	it('repaints at the first fence while a second probe is outstanding', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));
		await expect.poll(() => io.writes.join('')).toContain('one');

		// A kitty keyboard reply sends a second probe before the first one's fence.
		io.input.write('\x1b]11;rgb:1111/2222/3333\x07\x1b[?0u');
		await expect.poll(() => io.writes.filter((chunk) => chunk.includes(probe))).toHaveLength(2);
		const frames = io.writes.length;

		io.input.write('\x1b[?62;22c');

		await expect.poll(() => io.writes.length, { timeout: 100 }).toBe(frames + 1);
		controller.abort();
		await running;
	});

	it('holds the first frame until the probe is answered with probe: block', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal, probe: 'block' });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));
		await expect.poll(() => io.writes).toContain(probe);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(io.writes.join('')).not.toContain('one');

		// Replies before the DA1 fence leave the frame held.
		io.input.write('\x1b]11;rgb:1111/2222/3333\x07');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(io.writes.join('')).not.toContain('one');

		io.input.write('\x1b[?62;22c');

		await expect.poll(() => io.writes.join('')).toContain('one');
		controller.abort();
		await running;
	});

	it('paints without a probe answer after the block period', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal, probe: 'block' });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));

		await expect.poll(() => io.writes.join('')).toContain('one');
		controller.abort();
		await running;
	});

	it('does not hold a UI whose input is not a TTY with probe: block', async () => {
		using io = setup();
		io.input.isTTY = false;
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal, probe: 'block' });
		const running = ui.main();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('one'));

		await expect.poll(() => io.writes.join(''), { timeout: 100 }).toContain('one');
		controller.abort();
		await running;
	});

	it.each([
		['wraps frames in synchronized output once the terminal reports it', '\x1b[?2026;2$y', true],
		['leaves frames unwrapped without a reply', '', false],
	])('%s', async (_name, reply, synchronized) => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		const text = ui.document.createTextNode('one');
		ui.document.documentElement!.appendChild(text);
		await expect.poll(() => io.writes.join('')).toContain('one');
		expect(io.writes.join('')).not.toContain(beginSync);

		// A DECRQM 2026 reply: synchronized output is supported.
		io.input.write(reply);
		await new Promise((resolve) => setImmediate(resolve));
		text.data = 'two';

		await expect.poll(() => io.writes.at(-1)).toMatch(/two/);
		expect(io.writes.at(-1)!.startsWith(beginSync)).toBe(synchronized);
		controller.abort();
		await running;
	});
});

describe('UI color scheme', () => {
	it('subscribes to color scheme changes while running', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		await expect.poll(() => io.writes[0]).toContain('\x1b[?2031h');
		controller.abort();
		await running;
		expect(io.writes.at(-1)).toContain('\x1b[?2031l');
	});

	it('fires change at media query lists when the terminal switches scheme', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		const dark = ui.window.matchMedia('(prefers-color-scheme: dark)');
		const changes: boolean[] = [];
		dark.addEventListener('change', (event) => {
			changes.push((event as Event & { matches: boolean }).matches);
		});
		await expect.poll(() => io.writes).toContain(probe);

		// A DSR 997 notice: the terminal is now dark, then light again.
		io.input.write('\x1b[?997;1n');
		await expect.poll(() => dark.matches).toBe(true);
		io.input.write('\x1b[?997;2n');
		await expect.poll(() => dark.matches).toBe(false);
		expect(changes).toEqual([true, false]);
		controller.abort();
		await running;
	});

	it('probes the theme again when the terminal switches scheme, but not on its first report', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		const probes = (): number => io.writes.filter((chunk) => chunk === probe).length;
		await expect.poll(probes).toBe(1);

		// The first report, and the same scheme again, leave the colors the probe asked for standing.
		io.input.write('\x1b[?997;1n');
		await expect
			.poll(() => ui.window.matchMedia('(prefers-color-scheme: dark)').matches)
			.toBe(true);
		io.input.write('\x1b[?997;1n');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(probes()).toBe(1);

		// A switch asks again, so a theme that swaps its colors with the scheme repaints in the new ones.
		io.input.write('\x1b[?997;2n');
		await expect.poll(probes).toBe(2);
		controller.abort();
		await running;
	});

	it('takes a dark background as a dark scheme when the terminal names none', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		await expect.poll(() => io.writes).toContain(probe);

		// An OSC 11 reply: the background is near black.
		io.input.write('\x1b]11;rgb:1e1e/1e1e/2e2e\x1b\\');
		await expect
			.poll(() => ui.window.matchMedia('(prefers-color-scheme: dark)').matches)
			.toBe(true);
		controller.abort();
		await running;
	});
});

interface TestIO extends Disposable {
	input: PassThrough & { isTTY: boolean };
	output: Writable;
	width: number;
	height: number;
	writes: string[];
}

function setup(onWrite?: (chunk: string, input: PassThrough) => void): TestIO {
	const writes: string[] = [];
	// A terminal input; createUI only probes a TTY.
	const input = Object.assign(new PassThrough(), { isTTY: true });
	const output = new Writable({
		write(bytes: Buffer, _encoding, complete) {
			const chunk = bytes.toString('latin1');
			writes.push(chunk);
			onWrite?.(chunk, input);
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
