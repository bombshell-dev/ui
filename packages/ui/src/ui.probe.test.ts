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
			writes.push(bytes.toString('latin1'));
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
