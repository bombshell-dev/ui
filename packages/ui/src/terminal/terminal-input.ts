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
import type {
	NativeKeyboardEvent,
	NativePointerEvent,
	NativeWheelEvent,
} from '../events/native-dispatch.ts';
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
 * The native keyboard events a parsed terminal key stands for, for a terminal that reports
 * presses only: each press becomes a keydown followed by a keyup, and parsed releases are
 * dropped so a terminal that does report them does not deliver two keyups.
 */
export function nativeKeyboardEvents(event: KeyEvent): NativeKeyboardEvent[] {
	if (event.type === 'keyup') {
		return [];
	}
	const init = keyInit(event);
	return [
		{ type: 'keydown', ...init, repeat: event.type === 'keyrepeat' },
		{ type: 'keyup', ...init },
	];
}

export interface KeyboardTranslator {
	(event: KeyEvent): NativeKeyboardEvent[];
	/**
	 * Pass the terminal's own releases through from now on instead of making keyups up. Keys
	 * held at this point already had a keyup made up, so their release is dropped, unless the
	 * key is pressed again first.
	 */
	reportReleases(): void;
}

/**
 * Translates parsed terminal keys to native keyboard events. Keyups are made up after each
 * press, as `nativeKeyboardEvents` does, until the terminal is known to report every release.
 */
export function createKeyboardTranslator(): KeyboardTranslator {
	let releases = false;
	// Keys pressed while keyups were made up, so their real release must not be dispatched.
	const synthesized = new Set<string>();
	// The DOM key each held key was pressed as: a release carries no text, so `A` would end as `a`.
	const held = new Map<string, string>();

	const translate = (event: KeyEvent): NativeKeyboardEvent[] => {
		if (!releases) {
			if (event.type === 'keyup') {
				synthesized.delete(event.code);
			} else {
				synthesized.add(event.code);
			}
			return nativeKeyboardEvents(event);
		}
		const init = keyInit(event);
		if (event.type === 'keydown') {
			// A fresh press means the key was released since, so its next release is real.
			synthesized.delete(event.code);
		}
		if (event.type !== 'keyup') {
			held.set(event.code, init.key);
			return [{ type: 'keydown', ...init, repeat: event.type === 'keyrepeat' }];
		}
		if (synthesized.delete(event.code)) {
			return [];
		}
		const key = held.get(event.code) ?? init.key;
		held.delete(event.code);
		return [{ type: 'keyup', ...init, key }];
	};
	return Object.assign(translate, {
		reportReleases() {
			releases = true;
		},
	});
}

function keyInit(event: KeyEvent): Omit<NativeKeyboardEvent, 'type' | 'repeat'> {
	const backtab = event.key === 'Backtab';
	const modifier = /^(Shift|Control|Alt|Meta|Super)(?:Left|Right)$/.exec(event.key)?.[1];
	const code = nativeCode(event.code);
	const altKey = event.alt === true;
	const ctrlKey = event.ctrl === true;
	return {
		key: backtab
			? 'Tab'
			: modifier === 'Super'
				? 'Meta'
				: (modifier ?? producedKey(event, altKey || ctrlKey) ?? event.key),
		...(code === undefined ? {} : { code }),
		altKey,
		ctrlKey,
		shiftKey: event.shift === true || backtab,
	};
}

/**
 * The character a press types, which is its DOM key. A terminal reporting every key as an
 * escape code names the unshifted key (`a` for Shift+A) and sends the typed text separately.
 */
function producedKey(event: KeyEvent, chorded: boolean): string | undefined {
	if (chorded || event.type === 'keyup' || event.text === undefined) {
		return undefined;
	}
	return [...event.text].length === 1 ? event.text : undefined;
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
