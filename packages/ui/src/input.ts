import type { Input, InputEvent as TerminalEvent, KeyEvent } from '@bomb.sh/tty';
import type { Readable } from 'node:stream';
import type { NativeKeyboardEvent } from './dispatch.ts';

/** The terminal-side members of a TTY input stream; absent on pipes and test streams. */
interface MaybeTTY {
	isTTY?: boolean;
	isRaw?: boolean;
	setRawMode?(mode: boolean): unknown;
}

export interface ReadInputOptions {
	parser: Input;
	/** Receives every event the parser produces, in order. */
	handle(events: TerminalEvent[]): void;
}

/**
 * Read `stream` through the terminal input parser until disposed.
 *
 * Puts a TTY into raw mode so keys arrive unbuffered and Ctrl+C reaches the parser instead of
 * raising SIGINT. Disposal restores raw mode and pauses a stream that was not flowing before.
 */
export function readInput(stream: Readable, { parser, handle }: ReadInputOptions): Disposable {
	const tty = stream as Readable & MaybeTTY;
	const raw = tty.isTTY === true && typeof tty.setRawMode === 'function';
	const wasRaw = tty.isRaw === true;
	const wasFlowing = stream.readableFlowing === true;
	let flush: ReturnType<typeof setTimeout> | undefined;

	const scan = (bytes?: Uint8Array): void => {
		clearTimeout(flush);
		const { events, pending } = parser.scan(bytes);
		if (pending) {
			// A lone ESC may start a sequence; it is only the Escape key once nothing follows it.
			flush = setTimeout(scan, pending.delay);
		}
		if (events.length > 0) {
			handle(events);
		}
	};
	const onData = (chunk: Uint8Array | string): void => {
		scan(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
	};

	if (raw) {
		tty.setRawMode!(true);
	}
	stream.on('data', onData);

	return {
		[Symbol.dispose]() {
			clearTimeout(flush);
			stream.off('data', onData);
			if (!wasFlowing) {
				stream.pause();
			}
			if (raw) {
				tty.setRawMode!(wasRaw);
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
