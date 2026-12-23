import { PassThrough } from 'node:stream';
import { createInput, type KeyEvent } from '@bomb.sh/tty';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { NativeKeyboardEvent } from '../events/native-dispatch.ts';
import {
	createKeyboardTranslator,
	createPointerTranslator,
	nativeKeyboardEvents,
	makeRaw,
	onTerminalEvents,
} from './terminal-input.ts';

async function parse(bytes: string): Promise<NativeKeyboardEvent[]> {
	const parser = await createInput();
	const { events } = parser.scan(Buffer.from(bytes));
	return events.flatMap((event) => nativeKeyboardEvents(event as KeyEvent));
}

describe('createKeyboardTranslator', () => {
	async function translate(bytes: string[], reportReleasesAfter = 0): Promise<string[]> {
		const parser = await createInput();
		const translateKey = createKeyboardTranslator();
		const received: string[] = [];
		bytes.forEach((chunk, index) => {
			if (index === reportReleasesAfter) {
				translateKey.reportReleases();
			}
			for (const event of parser.scan(Buffer.from(chunk)).events) {
				for (const native of translateKey(event as KeyEvent)) {
					received.push(`${native.type}:${native.key}`);
				}
			}
		});
		return received;
	}

	it('makes keyups up until the terminal reports releases', async () => {
		expect(await translate(['a', '\x1b[97;1:3u'], Infinity)).toEqual(['keydown:a', 'keyup:a']);
	});

	it('passes the terminal releases through once it reports them', async () => {
		expect(await translate(['\x1b[97;;97u', '\x1b[13u', '\x1b[13;1:3u', '\x1b[97;1:3u'])).toEqual([
			'keydown:a',
			'keydown:Enter',
			'keyup:Enter',
			'keyup:a',
		]);
	});

	it('names a shifted press by its typed text, and its release the same', async () => {
		expect(await translate(['\x1b[97;2;65u', '\x1b[97;2:3u'])).toEqual(['keydown:A', 'keyup:A']);
	});

	it('marks repeats without making a keyup up', async () => {
		const parser = await createInput();
		const translateKey = createKeyboardTranslator();
		translateKey.reportReleases();
		const [event] = parser.scan(Buffer.from('\x1b[97;1:2u')).events;
		expect(translateKey(event as KeyEvent)).toEqual([
			expect.objectContaining({ type: 'keydown', key: 'a', repeat: true }),
		]);
	});

	it('drops the release of a key already given a made-up keyup', async () => {
		// `a` is pressed before releases are reported, and released after.
		expect(await translate(['\x1b[97;;97u', '\x1b[97;1:3u'], 1)).toEqual(['keydown:a', 'keyup:a']);
	});

	it('still drops that release after the held key repeats', async () => {
		expect(await translate(['\x1b[97;;97u', '\x1b[97;1:2u', '\x1b[97;1:3u'], 1)).toEqual([
			'keydown:a',
			'keyup:a',
			'keydown:a',
		]);
	});

	it('dispatches a bare modifier press and release', async () => {
		expect(await translate(['\x1b[57441;2u', '\x1b[57441;1:3u'])).toEqual([
			'keydown:Shift',
			'keyup:Shift',
		]);
	});

	it('keeps the release of a key pressed and released before the switch', async () => {
		expect(await translate(['a', '\x1b[97u', '\x1b[97;1:3u'], 1)).toEqual([
			'keydown:a',
			'keyup:a',
			'keydown:a',
			'keyup:a',
		]);
	});

	it('keeps the release of Ctrl+C pressed before the switch', async () => {
		expect(await translate(['\x03', '\x1b[99;5u', '\x1b[99;5:3u'], 1)).toEqual([
			'keydown:c',
			'keyup:c',
			'keydown:c',
			'keyup:c',
		]);
	});
});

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

describe('onTerminalEvents', () => {
	async function setup() {
		const stream = new PassThrough();
		const controller = new AbortController();
		onTestFinished(() => controller.abort());
		const parser = await createInput({ escLatency: 5 });
		const events = onTerminalEvents({ readable: stream, parser, signal: controller.signal });
		return { stream, controller, iterator: events[Symbol.asyncIterator]() };
	}

	it('scans chunks from the stream', async () => {
		const { stream, iterator } = await setup();
		const batch = iterator.next();
		stream.write('ab');
		await expect(batch).resolves.toEqual({
			done: false,
			value: [
				expect.objectContaining({ type: 'keydown', key: 'a' }),
				expect.objectContaining({ type: 'keydown', key: 'b' }),
			],
		});
	});

	it('resolves a lone ESC as Escape after the parser latency', async () => {
		const { stream, iterator } = await setup();
		vi.useFakeTimers();
		try {
			const received = vi.fn();
			const batch = iterator.next().then(received);
			stream.write('\x1b');
			await vi.advanceTimersByTimeAsync(4);
			expect(received).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(1);
			await batch;
			expect(received).toHaveBeenCalledWith({
				done: false,
				value: [expect.objectContaining({ type: 'keydown', key: 'Escape' })],
			});
		} finally {
			vi.useRealTimers();
		}
	});

	it('stops reading on abort and pauses the stream on disposal', async () => {
		const { stream, iterator, controller } = await setup();
		const raw = makeRaw(stream);
		const pending = iterator.next();
		expect(stream.listenerCount('data')).toBe(1);
		controller.abort();
		raw[Symbol.dispose]();
		stream.write('a');
		await expect(pending).resolves.toEqual({ done: true, value: undefined });
		expect(stream.listenerCount('data')).toBe(0);
		expect(stream.isPaused()).toBe(true);
	});
});

describe('makeRaw', () => {
	it('leaves a stream that was already flowing in flowing mode', () => {
		const stream = new PassThrough();
		stream.resume();
		const raw = makeRaw(stream);
		raw[Symbol.dispose]();
		expect(stream.isPaused()).toBe(false);
	});

	it.each([false, true])('enters raw mode on a TTY and restores isRaw=%s', (wasRaw) => {
		const stream = Object.assign(new PassThrough(), {
			isTTY: true,
			isRaw: wasRaw,
			setRawMode: vi.fn(),
		});
		const raw = makeRaw(stream);
		expect(stream.setRawMode.mock.calls).toEqual([[true]]);
		raw[Symbol.dispose]();
		expect(stream.setRawMode.mock.calls).toEqual([[true], [wasRaw]]);
	});
});

describe('createPointerTranslator', () => {
	it('releases every held button for a release report without a button', () => {
		const translate = createPointerTranslator();
		translate({ type: 'mousedown', button: 'left', x: 0, y: 0 });
		translate({ type: 'mousedown', button: 'right', x: 0, y: 0 });
		expect(translate({ type: 'mouseup', button: 'release', x: 1, y: 2, ctrl: true })).toEqual([
			{ type: 'pointerup', button: 0, x: 1, y: 2, altKey: false, ctrlKey: true, shiftKey: false },
			{ type: 'pointerup', button: 2, x: 1, y: 2, altKey: false, ctrlKey: true, shiftKey: false },
		]);
		expect(translate({ type: 'mouseup', button: 'release', x: 1, y: 2 })).toEqual([]);
	});

	it('reports wheel ticks as line deltas and drags as moves', () => {
		const translate = createPointerTranslator();
		expect(translate({ type: 'wheel', direction: 'up', x: 0, y: 0 })).toMatchObject([
			{ type: 'wheel', deltaY: -1 },
		]);
		expect(translate({ type: 'mousemove', button: 'left', x: 3, y: 0 })).toMatchObject([
			{ type: 'pointermove', x: 3 },
		]);
	});
});
