import { once } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { detectTerminal } from '@bomb.sh/tty';
import { describe, expect, test, vi } from 'vitest';
import { createUI, terminalSettings } from './ui.ts';

const mouseSettings = terminalSettings({ mouse: true });
const apply = Buffer.from(mouseSettings.apply).toString('utf8');
const restore = Buffer.from(mouseSettings.revert).toString('utf8');
const probe = Buffer.from((await detectTerminal()).probe).toString('utf8');

describe('UI lifecycle', () => {
	test('does not change terminal settings when main was never called', async () => {
		using io = setup();
		const controller = new AbortController();
		await createUI({ ...io, signal: controller.signal });
		expect(io.writes).toEqual([]);

		controller.abort();
		await nextTurn();
		expect(io.writes).toEqual([]);
	});

	test('does not start when the signal is already aborted', async () => {
		using io = setup();
		const controller = new AbortController();
		controller.abort();
		const ui = await createUI({ ...io, signal: controller.signal });
		ui.document.documentElement!.appendChild(ui.document.createTextNode('unused'));

		await ui.main();
		await ui.main();
		expect(io.writes).toEqual([]);
	});

	test('keeps a frame intact when the terminal resizes while it is being written', async () => {
		// A stream may hold a chunk until it has written it, after tty's next update.
		const held: { bytes: Uint8Array; sent: string; complete: () => void }[] = [];
		let holding = true;
		const input = Object.assign(new PassThrough(), { isTTY: false });
		const output = Object.assign(
			new Writable({
				write(bytes: Buffer, _encoding, complete) {
					if (!holding) return complete();
					held.push({
						bytes,
						sent: Buffer.from(bytes).toString('utf8'),
						complete: () => complete(),
					});
				},
			}),
			{ columns: 20, rows: 4 },
		);
		const controller = new AbortController();
		const ui = await createUI({ input, output, signal: controller.signal });
		const running = ui.main();
		const release = async (): Promise<void> => {
			await expect.poll(() => held.length).toBeGreaterThan(0);
			held.pop()!.complete();
		};
		// The terminal settings.
		await release();
		ui.document.documentElement!.appendChild(ui.document.createTextNode('frame'));
		await expect.poll(() => held.some(({ sent }) => sent.includes('frame'))).toBe(true);
		const frame = held.at(-1)!;

		output.columns = 30;
		output.rows = 6;
		output.emit('resize');

		expect(Buffer.from(frame.bytes).toString('utf8')).toBe(frame.sent);
		holding = false;
		for (const { complete } of held.splice(0)) complete();
		controller.abort();
		await running;
		input.destroy();
		output.destroy();
	});

	test('repeated main calls return the same running task', async () => {
		using io = setup();
		const { writes } = io;
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		try {
			expect(ui.main()).toBe(running);
			controller.abort();
			expect(ui.main()).toBe(running);
		} finally {
			controller.abort();
			await running;
		}

		expect(ui.main()).toBe(running);
		expect(writes).toEqual([apply, restore]);
	});

	test('leaves mouse tracking off with mouse: false', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal, mouse: false });
		const running = ui.main();
		controller.abort();
		await running;

		// Hide the cursor, enter the alternate buffer and follow color scheme changes (2031), then the reverse.
		expect(io.writes).toEqual([
			'\x1b[?25l\x1b[?1049h\x1b[?2031h',
			'\x1b[?2031l\x1b[?1049l\x1b[?25h',
		]);
	});

	test('tracks the mouse by default', async () => {
		using io = setup();
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		controller.abort();
		await running;

		// The settings above plus any-event mouse tracking (1003) with SGR reports (1006).
		expect(io.writes).toEqual([
			'\x1b[?25l\x1b[?1049h\x1b[?2031h\x1b[?1003h\x1b[?1006h',
			'\x1b[?1006l\x1b[?1003l\x1b[?2031l\x1b[?1049l\x1b[?25h',
		]);
	});

	test('does not probe after abort while applying terminal settings', async () => {
		const applied = Promise.withResolvers<void>();
		using io = setup((chunk, complete) => {
			if (chunk === apply) {
				void applied.promise.then(() => complete());
			} else {
				complete();
			}
		});
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();

		try {
			expect(io.writes).toEqual([apply]);
			controller.abort();
			applied.resolve();
			await running;

			expect(io.writes).toEqual([apply, restore]);
			expect(io.input.listenerCount('data')).toBe(0);
		} finally {
			controller.abort();
			applied.resolve();
			await running;
		}
	});

	test('main waits for pending output and terminal restoration after abort', async () => {
		const output = Promise.withResolvers<void>();
		const restoration = Promise.withResolvers<void>();
		let frames = 0;
		using io = setup((chunk, complete) => {
			if (chunk === apply || chunk === probe) {
				complete();
			} else if (chunk === restore) {
				void restoration.promise.then(() => complete());
			} else if (++frames === 2) {
				void output.promise.then(() => complete());
			} else {
				complete();
			}
		});
		const { writes } = io;
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const running = ui.main();
		let settled = false;
		void running.then(
			() => {
				settled = true;
			},
			() => {
				settled = true;
			},
		);

		try {
			const { document } = ui;
			document.documentElement!.appendChild(document.createTextNode('first'));
			await nextTurn();
			expect(frames).toBe(1);

			document.documentElement!.appendChild(document.createTextNode(' second'));
			await nextTurn();
			expect(frames).toBe(2);

			controller.abort();
			expect(ui.main()).toBe(running);
			await nextTurn();
			expect(settled).toBe(false);
			expect(writes).not.toContain(restore);

			output.resolve();
			await nextTurn();
			expect(writes.at(-1)).toBe(restore);
			expect(settled).toBe(false);

			restoration.resolve();
			await running;
			expect(ui.main()).toBe(running);
			expect(frames).toBe(2);
		} finally {
			controller.abort();
			output.resolve();
			restoration.resolve();
			await running;
		}
	});

	test('Ctrl+C propagates a frame failure during shutdown', async () => {
		using io = setup();
		const controller = new AbortController();
		const started = Promise.withResolvers<void>();
		const failure = new TestRenderError();
		const ui = await createUI({
			...io,
			signal: controller.signal,
			clock: {
				async next(signal) {
					started.resolve();
					await once(signal, 'abort');
					throw failure;
				},
			},
		});
		const running = ui.main();
		try {
			ui.document.documentElement!.appendChild(ui.document.createTextNode('pending'));
			await started.promise;
			io.input.write('\x03');
			await expect(running).rejects.toBe(failure);
			expect(io.writes).toEqual([apply, probe, restore]);
		} finally {
			controller.abort();
			await running.catch(() => {});
		}
	});

	test('main propagates a render failure after restoring terminal settings', async () => {
		using io = setup();
		const { writes } = io;
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const failure = new TestRenderError();
		const text = ui.document.createTextNode('unreadable');
		Object.defineProperty(text, 'data', {
			get() {
				throw failure;
			},
		});
		const running = ui.main();

		try {
			const failed = expect(running).rejects.toBe(failure);
			ui.document.documentElement!.appendChild(text);
			await failed;

			controller.abort();
			expect(ui.main()).toBe(running);
			await expect(ui.main()).rejects.toBe(failure);
			expect(writes).toEqual([apply, probe, restore]);
		} finally {
			controller.abort();
			await running.catch(() => {});
		}
	});

	test('rejects setup failure without attempting terminal restoration', async () => {
		const failure = new Error('setup failed');
		using io = setup((_chunk, complete) => complete(failure));
		const controller = new AbortController();
		const ui = await createUI({ ...io, signal: controller.signal });
		const write = vi.spyOn(io.output, 'write');
		const outputError = once(io.output, 'error');
		const running = ui.main();

		try {
			await expect(running).rejects.toBe(failure);
			await expect(outputError).resolves.toEqual([failure]);
			expect(write).toHaveBeenCalledTimes(1);
			expect(io.writes).toEqual([apply]);
		} finally {
			controller.abort();
			write.mockRestore();
			await running.catch(() => {});
		}
	});
});

type CompleteWrite = (error?: Error | null) => void;

interface TestIO extends Disposable {
	input: PassThrough;
	output: Writable;
	width: number;
	height: number;
	writes: string[];
}

function setup(onWrite?: (chunk: string, complete: CompleteWrite) => void): TestIO {
	const writes: string[] = [];
	// A terminal input; createUI only probes a TTY.
	const input = Object.assign(new PassThrough(), { isTTY: true });
	const output = new Writable({
		write(bytes: Buffer, _encoding, complete) {
			const chunk = bytes.toString('utf8');
			writes.push(chunk);
			if (onWrite) {
				onWrite(chunk, complete);
			} else {
				complete();
			}
		},
	});
	return {
		input,
		output,
		width: 80,
		height: 24,
		writes,
		[Symbol.dispose]() {
			input.destroy();
			output.destroy();
		},
	};
}

function nextTurn(): Promise<void> {
	return new Promise((resolve) => setImmediate(resolve));
}

class TestRenderError extends Error {
	readonly code = 'CLACK_UI_TEST_RENDER_FAILURE';

	constructor() {
		super('render failed');
		this.name = 'TestRenderError';
	}
}
