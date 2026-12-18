import type {
	Input,
	InputEvent as TerminalEvent,
	KeyEvent,
	MouseDownEvent,
	MouseMoveEvent,
	MouseUpEvent,
	WheelEvent as TerminalWheelEvent,
} from '@bomb.sh/tty';
import type { Readable } from 'node:stream';
import type { NativeKeyboardEvent, NativePointerEvent, NativeWheelEvent } from './dispatch.ts';
import type { EventEmitter } from 'node:events';

interface MaybeTTY {
	isTTY?: boolean;
	isRaw?: boolean;
	setRawMode?(mode: boolean): unknown;
}

/**
 * An explicitly managed resource to place a stream in raw mode and
 * then return it to whichever state it was previously.
 */
export function makeRaw(stream: Readable & MaybeTTY): Disposable {
	const raw = stream.isTTY === true && typeof stream.setRawMode === 'function';
	const wasRaw = stream.isRaw === true;
	const wasFlowing = stream.readableFlowing === true;

	if (raw) {
		stream.setRawMode!(true);
	}

	return {
		[Symbol.dispose]() {
			if (raw) {
				stream.setRawMode!(wasRaw);
			}
			if (!wasFlowing) {
				stream.pause();
			}
		},
	};
}

export interface TerminalEventsOptions {
	parser: Input;
	readable: Readable;
	signal: AbortSignal;
}

/**
 * Loop over a series of TTY events coming from an input stream
 */
export function onTerminalEvents(
	options: TerminalEventsOptions,
): AsyncIterable<TerminalEvent[], void, void> {
	const { parser, readable, signal } = options;

	return {
		async *[Symbol.asyncIterator]() {
			if (signal.aborted) {
				return;
			}

			using bytes = onBytes({ readable, signal });

			using flushable = createFlushable(bytes, signal);

			for await (const bytes of flushable) {
				if (signal.aborted) {
					break;
				}

				const { events, pending } = parser.scan(bytes.value);
				if (pending) {
					flushable.flushAt(pending.delay);
				}
				if (events.length > 0) {
					yield events;
				}
			}
		},
	};
}

/**
 * The native keyboard events a parsed terminal key stands for.
 *
 * `createUI` does not enable the Kitty keyboard protocol, so terminals report presses only:
 * each press becomes a keydown followed by a keyup, and parsed releases are dropped so a
 * terminal already in that mode does not deliver two keyups.
 */
export function nativeKeyboardEvents(event: KeyEvent): NativeKeyboardEvent[] {
	if (event.type === 'keyup') {
		return [];
	}
	const backtab = event.key === 'Backtab';
	const modifier = /^(Shift|Control|Alt|Meta|Super)(?:Left|Right)$/.exec(event.key)?.[1];
	const code = nativeCode(event.code);
	const init = {
		key: backtab ? 'Tab' : modifier === 'Super' ? 'Meta' : (modifier ?? event.key),
		...(code === undefined ? {} : { code }),
		altKey: event.alt === true,
		ctrlKey: event.ctrl === true,
		shiftKey: event.shift === true || backtab,
	};
	return [
		{ type: 'keydown', ...init, repeat: event.type === 'keyrepeat' },
		{ type: 'keyup', ...init },
	];
}

export type TerminalMouseEvent =
	| MouseDownEvent
	| MouseUpEvent
	| MouseMoveEvent
	| TerminalWheelEvent;

/** `MouseEvent.button` values for the buttons a terminal reports. */
const BUTTONS = { left: 0, middle: 1, right: 2 } as const;

/**
 * Translates parsed terminal mouse reports to native pointer events. It remembers the
 * pressed buttons, because older protocols report one release for all of them.
 */
export function createPointerTranslator(): (
	event: TerminalMouseEvent,
) => (NativePointerEvent | NativeWheelEvent)[] {
	const pressed = new Set<number>();
	return (event) => {
		const init = {
			x: event.x,
			y: event.y,
			altKey: event.alt === true,
			ctrlKey: event.ctrl === true,
			shiftKey: event.shift === true,
		};
		switch (event.type) {
			case 'wheel':
				return [{ type: 'wheel', ...init, deltaY: event.direction === 'up' ? -1 : 1 }];
			// The dispatch tracks held buttons itself, so a drag is a plain move.
			case 'mousemove':
				return [{ type: 'pointermove', ...init }];
			case 'mousedown': {
				const button = BUTTONS[event.button];
				pressed.add(button);
				return [{ type: 'pointerdown', ...init, button }];
			}
			case 'mouseup': {
				const released = event.button === 'release' ? [...pressed] : [BUTTONS[event.button]];
				for (const button of released) {
					pressed.delete(button);
				}
				return released.map((button) => ({ type: 'pointerup', ...init, button }));
			}
		}
	};
}

export function isTerminalMouseEvent(event: TerminalEvent): event is TerminalMouseEvent {
	return (
		event.type === 'mousedown' ||
		event.type === 'mouseup' ||
		event.type === 'mousemove' ||
		event.type === 'wheel'
	);
}

interface Flush extends Disposable {
	flushAt: (delay: number) => void;
}

function just<T, TReturn, TNext>(
	source: AsyncIterator<T, TReturn, TNext>,
): AsyncIterator<Just<T>, TReturn, TNext> {
	return {
		async next(...args) {
			const result = await source.next(...args);
			if (result.done) {
				return result;
			}
			return { done: false, value: { type: 'just', value: result.value } };
		},
	};
}

function createFlushable<T, TReturn, TNext>(
	iterable: AsyncIterable<T, TReturn, TNext>,
	signal: AbortSignal,
): AsyncIterable<Maybe<T>, TReturn | undefined, TNext> & Flush {
	type Wake = IteratorReturnResult<undefined> | IteratorYieldResult<Nothing>;
	let wake = Promise.withResolvers<Wake>();
	let stopped = signal.aborted;
	const onAbort = () => {
		stopped = true;
		wake.resolve({ done: true, value: undefined });
	};
	signal.addEventListener('abort', onAbort);
	let deadline: ReturnType<typeof setTimeout> | undefined = undefined;

	const nothing = {
		done: false,
		value: { type: 'nothing', value: undefined },
	} as const;

	return {
		flushAt: (delay) => {
			clearTimeout(deadline);
			deadline = setTimeout(wake.resolve, delay, nothing);
		},
		[Symbol.asyncIterator]() {
			const source = just(iterable[Symbol.asyncIterator]());
			let next = source.next();
			return {
				async next() {
					if (stopped) {
						return { done: true, value: undefined };
					}

					const outcome = await Promise.race([next, wake.promise]);

					if (!outcome.done) {
						clearTimeout(deadline);
						wake = Promise.withResolvers<Wake>();
						if (outcome.value.type === 'just') {
							next = source.next();
						}
					}

					return outcome;
				},
			};
		},
		[Symbol.dispose]() {
			clearTimeout(deadline);
			onAbort();
			signal.removeEventListener('abort', onAbort);
		},
	};
}

/**
 * Convert any event emitter event stream into a async iterable
 */
function onEvent<T>(
	target: EventEmitter,
	{ event, signal }: { event: string; signal: AbortSignal },
): AsyncIterable<T> & Disposable {
	let buffer: T[] = [];
	let available = Promise.withResolvers<'events' | 'aborted'>();
	const handleEvent = (event: T) => {
		buffer.push(event);
		available.resolve('events');
	};

	target.on(event, handleEvent);

	const onAbort = () => {
		available.resolve('aborted');
		target.off(event, handleEvent);
		signal.removeEventListener('abort', onAbort);
	};

	signal.addEventListener('abort', onAbort);

	return {
		async *[Symbol.asyncIterator]() {
			while (!signal.aborted) {
				const result = await available.promise;
				available = Promise.withResolvers();
				if (result === 'aborted') {
					return;
				}
				const events = buffer;
				buffer = [];
				for (const event of events) {
					yield event;
					if (signal.aborted) {
						return;
					}
				}
			}
		},
		[Symbol.dispose]() {
			onAbort();
		},
	};
}

function onBytes(options: { readable: Readable; signal: AbortSignal }) {
	const { readable, signal } = options;
	const listener = onEvent<Uint8Array | string>(readable, { event: 'data', signal });
	return {
		async *[Symbol.asyncIterator]() {
			for await (const chunk of listener) {
				if (signal.aborted) {
					return;
				}
				yield typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
			}
		},
		[Symbol.dispose]() {
			listener[Symbol.dispose]();
		},
	};
}

type Nothing = {
	type: 'nothing';
	value: undefined;
};

type Just<T> = {
	type: 'just';
	value: T;
};

type Maybe<T> = Just<T> | Nothing;

const punctuationCodes = new Map([
	['`', 'Backquote'],
	['-', 'Minus'],
	['=', 'Equal'],
	['[', 'BracketLeft'],
	[']', 'BracketRight'],
	['\\', 'Backslash'],
	[';', 'Semicolon'],
	["'", 'Quote'],
	[',', 'Comma'],
	['.', 'Period'],
	['/', 'Slash'],
	[' ', 'Space'],
]);

const namedCodes =
	/^(?:F\d{1,2}|Arrow(?:Up|Down|Left|Right)|Home|End|Insert|Delete|PageUp|PageDown|Tab|Enter|Escape|Backspace|Numpad\w+|(?:Shift|Control|Alt|Meta)(?:Left|Right)|CapsLock|NumLock|ScrollLock)$/;

/**
 * The DOM `code` for a parsed key, when it names a physical key. Legacy terminals report the
 * typed character instead (`!`, `é`), which identifies no key, so those get no code.
 */
function nativeCode(code: string): string | undefined {
	if (/^[a-z]$/i.test(code)) {
		return `Key${code.toUpperCase()}`;
	}
	if (/^[0-9]$/.test(code)) {
		return `Digit${code}`;
	}
	if (code === 'Backtab') {
		return 'Tab';
	}
	const superKey = /^Super(Left|Right)$/.exec(code);
	if (superKey) {
		return `Meta${superKey[1]}`;
	}
	return punctuationCodes.get(code) ?? (namedCodes.test(code) ? code : undefined);
}
