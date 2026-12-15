import { PassThrough } from 'node:stream';
import { createInput, type InputEvent as TerminalEvent, type KeyEvent } from '@bomb.sh/tty';
import { describe, expect, it, vi } from 'vitest';
import type { NativeKeyboardEvent } from './dispatch.ts';
import { nativeKeyboardEvents, readInput } from './input.ts';

async function parse(bytes: string): Promise<NativeKeyboardEvent[]> {
	const parser = await createInput();
	const { events } = parser.scan(Buffer.from(bytes));
	return events.flatMap((event) => nativeKeyboardEvents(event as KeyEvent));
}

describe('nativeKeyboardEvents', () => {
	it.each([
		['a', { key: 'a', code: 'KeyA', altKey: false, ctrlKey: false, shiftKey: false }],
		['A', { key: 'A', code: 'KeyA', altKey: false, ctrlKey: false, shiftKey: false }],
		['1', { key: '1', code: 'Digit1', altKey: false, ctrlKey: false, shiftKey: false }],
		[' ', { key: ' ', code: 'Space', altKey: false, ctrlKey: false, shiftKey: false }],
		['/', { key: '/', code: 'Slash', altKey: false, ctrlKey: false, shiftKey: false }],
		['!', { key: '!', altKey: false, ctrlKey: false, shiftKey: false }],
		['é', { key: 'é', altKey: false, ctrlKey: false, shiftKey: false }],
		['\r', { key: 'Enter', code: 'Enter', altKey: false, ctrlKey: false, shiftKey: false }],
		['\t', { key: 'Tab', code: 'Tab', altKey: false, ctrlKey: false, shiftKey: false }],
		['\x1b[Z', { key: 'Tab', code: 'Tab', altKey: false, ctrlKey: false, shiftKey: true }],
		[
			'\x7f',
			{ key: 'Backspace', code: 'Backspace', altKey: false, ctrlKey: false, shiftKey: false },
		],
		['\x1b[3~', { key: 'Delete', code: 'Delete', altKey: false, ctrlKey: false, shiftKey: false }],
		[
			'\x1b[1;2D',
			{ key: 'ArrowLeft', code: 'ArrowLeft', altKey: false, ctrlKey: false, shiftKey: true },
		],
		['\x03', { key: 'c', code: 'KeyC', altKey: false, ctrlKey: true, shiftKey: false }],
		['\x1bOP', { key: 'F1', code: 'F1', altKey: false, ctrlKey: false, shiftKey: false }],
	])('maps %j to a keydown and keyup', async (bytes, init) => {
		expect(await parse(bytes)).toEqual([
			{ type: 'keydown', ...init, repeat: false },
			{ type: 'keyup', ...init },
		]);
	});

	it('maps each character of a pasted run to its own press', async () => {
		const events = await parse('hi');
		expect(events.map((event) => `${event.type}:${event.key}`)).toEqual([
			'keydown:h',
			'keyup:h',
			'keydown:i',
			'keyup:i',
		]);
	});

	it('marks repeats and drops reported releases', () => {
		expect(nativeKeyboardEvents({ type: 'keyrepeat', key: 'a', code: 'a' })).toEqual([
			expect.objectContaining({ type: 'keydown', key: 'a', repeat: true }),
			expect.objectContaining({ type: 'keyup', key: 'a' }),
		]);
		expect(nativeKeyboardEvents({ type: 'keyup', key: 'a', code: 'a' })).toEqual([]);
	});

	it('names modifier keys by their DOM key', () => {
		expect(
			nativeKeyboardEvents({ type: 'keydown', key: 'ShiftLeft', code: 'ShiftLeft' })[0],
		).toEqual(expect.objectContaining({ key: 'Shift', code: 'ShiftLeft' }));
		expect(
			nativeKeyboardEvents({ type: 'keydown', key: 'SuperRight', code: 'SuperRight' })[0],
		).toEqual(expect.objectContaining({ key: 'Meta', code: 'MetaRight' }));
	});
});

describe('readInput', () => {
	interface Reading<T> {
		stream: T;
		received: TerminalEvent[];
		reading: Disposable;
	}

	async function setup<T extends PassThrough>(
		stream: T = new PassThrough() as T,
	): Promise<Reading<T>> {
		const parser = await createInput({ escLatency: 5 });
		const received: TerminalEvent[] = [];
		const reading = readInput(stream, {
			parser,
			handle: (events) => received.push(...events),
		});
		return { stream, received, reading };
	}

	it('scans chunks from the stream', async () => {
		const { stream, received, reading } = await setup();
		stream.write('ab');
		await vi.waitFor(() =>
			expect(received.map((event) => event.type)).toEqual(['keydown', 'keydown']),
		);
		reading[Symbol.dispose]();
	});

	it('resolves a lone ESC as Escape after the parser latency', async () => {
		const { stream, received, reading } = await setup();
		stream.write('\x1b');
		await new Promise((resolve) => setImmediate(resolve));
		expect(received).toEqual([]);
		await vi.waitFor(() =>
			expect(received).toEqual([expect.objectContaining({ type: 'keydown', key: 'Escape' })]),
		);
		reading[Symbol.dispose]();
	});

	it('stops reading and pauses the stream when disposed', async () => {
		const { stream, received, reading } = await setup();
		reading[Symbol.dispose]();
		stream.write('a');
		await new Promise((resolve) => setImmediate(resolve));
		expect(received).toEqual([]);
		expect(stream.listenerCount('data')).toBe(0);
		expect(stream.isPaused()).toBe(true);
	});

	it('leaves a stream that was already flowing in flowing mode', async () => {
		const stream = new PassThrough();
		stream.resume();
		const { reading } = await setup(stream);
		reading[Symbol.dispose]();
		expect(stream.isPaused()).toBe(false);
	});

	it.each([false, true])('enters raw mode on a TTY and restores isRaw=%s', async (wasRaw) => {
		const stream = Object.assign(new PassThrough(), {
			isTTY: true,
			isRaw: wasRaw,
			setRawMode: vi.fn(),
		});
		const { reading } = await setup(stream);
		expect(stream.setRawMode.mock.calls).toEqual([[true]]);
		reading[Symbol.dispose]();
		expect(stream.setRawMode.mock.calls).toEqual([[true], [wasRaw]]);
	});
});
