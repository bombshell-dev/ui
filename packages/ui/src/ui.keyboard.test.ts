import { PassThrough, Writable } from 'node:stream';
import { detectTerminal, progressiveInput } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createUI } from './ui.ts';
import type { KeyboardEvent } from './dom.ts';

const probe = Buffer.from((await detectTerminal()).probe).toString('latin1');
const enhancements = progressiveInput(0b11011);
const push = Buffer.from(enhancements.apply).toString('latin1');
const pop = Buffer.from(enhancements.revert).toString('latin1');
const fence = '\x1b[?62;22c';

describe('UI keyboard enhancements', () => {
	it('asks for the kitty keyboard enhancements and probes again', async () => {
		await using ui = await start({ first: '\x1b[?0u' + fence });
		await expect.poll(() => ui.io.writes).toContain(push + probe);
	});

	it('does not ask a terminal without the kitty keyboard protocol', async () => {
		await using ui = await start({ first: fence });
		ui.io.input.write('x');
		await expect.poll(() => ui.received).toEqual(['keydown:x', 'keyup:x']);
		expect(ui.io.writes.join('')).not.toContain(push);
	});

	it('passes real keyups through once the terminal honours every enhancement', async () => {
		await using ui = await start({ first: '\x1b[?0u' + fence, second: '\x1b[?27u' + fence });
		await expect.poll(() => ui.io.writes.filter((chunk) => chunk.endsWith(probe))).toHaveLength(2);

		ui.io.input.write('\x1b[97;2;65u');
		await expect.poll(() => ui.received).toEqual(['keydown:A']);
		ui.io.input.write('\x1b[13u\x1b[13;1:3u\x1b[97;2:3u');
		await expect
			.poll(() => ui.received)
			.toEqual(['keydown:A', 'keydown:Enter', 'keyup:Enter', 'keyup:A']);
	});

	it('pops the enhancements and keeps making keyups up when some are not honoured', async () => {
		await using ui = await start({ first: '\x1b[?0u' + fence, second: '\x1b[?3u' + fence });
		await expect.poll(() => ui.io.writes).toContain(pop);

		ui.io.input.write('x');
		await expect.poll(() => ui.received).toEqual(['keydown:x', 'keyup:x']);
	});

	it('pops the enhancements before restoring the terminal', async () => {
		const ui = await start({ first: '\x1b[?0u' + fence, second: '\x1b[?27u' + fence });
		await expect.poll(() => ui.io.writes.filter((chunk) => chunk.endsWith(probe))).toHaveLength(2);
		await ui[Symbol.asyncDispose]();
		expect(ui.io.writes.at(-2)).toBe(pop);
	});
});

interface Replies {
	/** The terminal's reply to the first probe. */
	first: string;
	/** Its reply to the probe after the enhancements are pushed. */
	second?: string;
}

async function start({ first, second }: Replies) {
	const io = setup((chunk, input) => {
		if (chunk === probe) {
			input.write(first);
		} else if (chunk === push + probe && second !== undefined) {
			input.write(second);
		}
	});
	const controller = new AbortController();
	const ui = await createUI({ ...io, signal: controller.signal });
	const received: string[] = [];
	for (const type of ['keydown', 'keyup']) {
		ui.document.addEventListener(type, (event) => {
			const key = event as KeyboardEvent;
			received.push(`${key.type}:${key.key}`);
		});
	}
	const running = ui.main();
	return {
		io,
		received,
		async [Symbol.asyncDispose]() {
			controller.abort();
			await running;
			io[Symbol.dispose]();
		},
	};
}

interface TestIO extends Disposable {
	input: PassThrough & { isTTY: boolean };
	output: Writable;
	width: number;
	height: number;
	writes: string[];
}

function setup(onWrite: (chunk: string, input: PassThrough) => void): TestIO {
	const writes: string[] = [];
	const input = Object.assign(new PassThrough(), { isTTY: true });
	const output = new Writable({
		write(bytes: Buffer, _encoding, complete) {
			const chunk = bytes.toString('latin1');
			writes.push(chunk);
			onWrite(chunk, input);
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
