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

	it('does not ask for colors when the first key is Ctrl+C', async () => {
		using io = setup();
		const ui = await createUI({ ...io, signal: new AbortController().signal });
		const running = ui.main();
		await expect.poll(() => io.writes).toContain(probe);
		io.input.write('\x03');
		await running.catch(() => {});
		expect(io.writes.join('').replaceAll(probe, '')).not.toContain('\x1b]11;?');
	});

	it.runIf(process.env.UI_ENGINE)(
		'asks again for its colors, once, when the terminal answers nothing before the first key',
		async () => {
			const query = '\x1b]10;?\x1b\\\x1b]11;?\x1b\\';
			using io = setup();
			const controller = new AbortController();
			const ui = await createUI({ ...io, signal: controller.signal });
			const running = ui.main();
			await expect.poll(() => io.writes).toContain(probe);
			expect(io.writes).not.toContain(query);
			io.input.write('a');
			await expect.poll(() => io.writes).toContain(query);
			io.input.write('b');
			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(io.writes.filter((chunk) => chunk === query)).toHaveLength(1);
			controller.abort();
			await running;
		},
	);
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
