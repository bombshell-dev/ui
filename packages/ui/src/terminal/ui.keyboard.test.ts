import { PassThrough, Writable } from 'node:stream';
import { detectTerminal, progressiveInput } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createUI } from './ui.ts';
import type { HTMLButtonElement, KeyboardEvent } from '../dom.ts';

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

	it('pops once and keeps making keyups up when the second probe gets no reply', async () => {
		const ui = await start({ first: '\x1b[?0u' + fence });
		await expect.poll(() => ui.io.writes).toContain(push + probe);

		ui.io.input.write('x');
		await expect.poll(() => ui.received).toEqual(['keydown:x', 'keyup:x']);
		await ui[Symbol.asyncDispose]();
		expect(ui.io.writes.filter((chunk) => chunk === pop)).toHaveLength(1);
		expect(ui.io.writes.at(-2)).toBe(pop);
	});

	it('pops only once when the enhancements are declined', async () => {
		const ui = await start({ first: '\x1b[?0u' + fence, second: '\x1b[?3u' + fence });
		await expect.poll(() => ui.io.writes).toContain(pop);
		await ui[Symbol.asyncDispose]();
		expect(ui.io.writes.filter((chunk) => chunk === pop)).toHaveLength(1);
	});

	it('ends on Ctrl+C reported as an escape code and pops the enhancements', async () => {
		await using ui = await start({ first: '\x1b[?0u' + fence, second: '\x1b[?27u' + fence });
		await expect.poll(() => ui.io.writes.filter((chunk) => chunk.endsWith(probe))).toHaveLength(2);

		ui.io.input.write('\x1b[99;5u');
		await ui.running;
		expect(ui.received).toEqual(['keydown:c']);
		expect(ui.io.writes.at(-2)).toBe(pop);
	});

	it('clicks the focused button on Space and Enter, with keyups made up or reported', async () => {
		for (const replies of [
			{ first: fence },
			{ first: '\x1b[?0u' + fence, second: '\x1b[?27u' + fence },
		]) {
			await using ui = await start(replies);
			await expect.poll(() => ui.io.writes.length).toBeGreaterThan(0);
			const button = ui.document.createElement('button') as HTMLButtonElement;
			ui.document.body!.append(button);
			let clicks = 0;
			button.addEventListener('click', () => clicks++);
			button.focus();

			if (replies.second) {
				await expect
					.poll(() => ui.io.writes.filter((chunk) => chunk.endsWith(probe)))
					.toHaveLength(2);
				ui.io.input.write('\x1b[32u');
				await expect.poll(() => ui.received).toEqual(['keydown: ']);
				expect(clicks).toBe(0);
				ui.io.input.write('\x1b[32;1:3u\x1b[13u');
			} else {
				ui.io.input.write(' \r');
			}
			await expect.poll(() => clicks).toBe(2);
		}
	});

	it('does not ask for the enhancements when the input is not a terminal', async () => {
		await using ui = await start({ first: '', tty: false });
		ui.io.input.write('\x1b[?0u' + fence);
		ui.io.input.write('x');
		await expect.poll(() => ui.received).toEqual(['keydown:x', 'keyup:x']);
		expect(ui.io.writes.join('')).not.toContain(push);
	});
});

interface Replies {
	/** The terminal's reply to the first probe. */
	first: string;
	/** Its reply to the probe after the enhancements are pushed. */
	second?: string;
	/** Whether the input is a terminal; defaults to true. */
	tty?: boolean;
}

async function start({ first, second, tty = true }: Replies) {
	const io = setup(tty, (chunk, input) => {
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
		document: ui.document,
		io,
		received,
		running,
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

function setup(tty: boolean, onWrite: (chunk: string, input: PassThrough) => void): TestIO {
	const writes: string[] = [];
	const input = Object.assign(new PassThrough(), { isTTY: tty });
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
