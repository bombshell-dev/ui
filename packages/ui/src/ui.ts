import {
	alternateBuffer,
	createInput,
	createTerm,
	cursor,
	detectTerminal,
	mouseTracking,
	settings,
	type RenderInfo,
	type Setting,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type HTMLDocument } from './dom.ts';
import { RenderApi } from './render.ts';
import { Layout } from './layout.ts';
import { asap, type FrameClock } from './frame-clock.ts';
import { createNativeDispatch } from './dispatch.ts';
import {
	createPointerTranslator,
	isTerminalMouseEvent,
	nativeKeyboardEvents,
	makeRaw,
	onTerminalEvents,
} from './input.ts';

export interface UI {
	document: HTMLDocument;
	main(): Promise<void>;
}

export interface UIOptions {
	/** Viewport rows. Defaults to the output terminal's rows, following resizes. */
	height?: number;
	/** Viewport columns. Defaults to the output terminal's columns, following resizes. */
	width?: number;
	/** Read from `main()` until it ends; a TTY is put into raw mode meanwhile. */
	input: Readable;
	output: Writable;
	/** Ends the UI. An unhandled Ctrl+C also ends it, without aborting this signal. */
	signal: AbortSignal;
	clock?: FrameClock;
	/**
	 * Track the mouse and dispatch pointer events. Defaults to true. Turn it off to keep the
	 * terminal's own text selection without a modifier key.
	 */
	mouse?: boolean;
	/**
	 * How the first frame waits on the terminal's probe replies, after CSS `font-display`.
	 * `'swap'`, the default, paints at once and paints again as replies change the theme or
	 * color depth. `'block'` holds the first frame until the terminal reports its background
	 * color, for at most 200 milliseconds, then swaps.
	 */
	probe?: 'swap' | 'block';
}

/** The longest a `probe: 'block'` UI holds its first frame for a probe reply, in milliseconds. */
const PROBE_BLOCK_PERIOD = 200;

export async function createUI(options: UIOptions): Promise<UI> {
	const { input, output, signal, clock = asap(), mouse = true, probe = 'swap' } = options;
	let { width, height } = viewport(options);

	const terminfo = await detectTerminal({ signal });
	const term = await createTerm({ width, height, terminfo });
	const parser = await createInput({ terminfo });
	const interrupt = new AbortController();
	const lifetime = AbortSignal.any([signal, interrupt.signal]);
	const render = new RenderApi({ signal: lifetime, clock });

	const document = createHTMLDocument((nodes) => render.request(nodes));
	const layout = new Layout(document.documentElement!);
	// Pointer input targets what is on screen: the boxes of the last rendered frame.
	let info: RenderInfo | undefined = undefined;
	const dispatch = createNativeDispatch(document, {
		elementFromPoint: (x, y) => (info ? layout.elementFromPoint(x, y, info) : null),
	});
	const translatePointer = createPointerTranslator();

	let running: Promise<void> | undefined = undefined;
	// OSC 11 is answered after OSC 10, so its reply means both theme colors have resolved.
	const background = Promise.withResolvers<void>();
	const exit = Promise.withResolvers<void>();

	/** Lay out again at a new size; replays re-run Clay layout, so unchanged subtrees reflow too. */
	function resize(next: { width: number; height: number }): void {
		if (next.width === width && next.height === height) return;
		({ width, height } = next);
		term.update([{ type: 'resize', width, height }]);
		render.request();
	}

	function renderLoop() {
		const onResize = (): void => resize(viewport(options));
		output.on('resize', onResize);
		// The terminal may have changed size between createUI and main.
		onResize();
		(async function start() {
			try {
				// Replies arrive on the input as capability events, which term.update folds in.
				// Only a terminal answers, and a piped input would leave the replies for the shell.
				if ((input as { isTTY?: boolean }).isTTY === true) {
					await write(output, terminfo.probe);
					if (probe === 'block') {
						await block(background.promise, lifetime);
					}
				}
				for await (const changes of render) {
					const ops = [...layout.layout({ changes, info })];
					const result = term.render(ops, { title: document.title });
					info = result.info;
					await write(output, result.output);
				}
				exit.resolve();
			} catch (cause) {
				exit.reject(cause);
				interrupt.abort();
			}
		})();

		return {
			async [Symbol.asyncDispose]() {
				output.off('resize', onResize);
				if (info) {
					// A frame without a title restores the terminal's own; replay keeps the cells.
					const reset = term.render([...layout.layout({ changes: new Set(), info })]);
					if (reset.output.length > 0) {
						await write(output, reset.output);
					}
				}
			},
		};
	}

	async function scanLoop() {
		if (lifetime.aborted) {
			return;
		}
		for await (const events of onTerminalEvents({ parser, readable: input, signal: lifetime })) {
			// In-band size reports go through resize() so pinned dimensions hold.
			term.update(events.filter((event) => event.type !== 'resize'));
			// A probe reply can change how the same tree paints (theme colors, color depth), and
			// term.update only takes effect on the next render.
			if (events.some((event) => event.type === 'capability')) {
				render.request();
			}
			if (events.some((event) => event.type === 'capability' && event.key === 'background-color')) {
				background.resolve();
			}
			for (const event of events) {
				if (event.type === 'resize') {
					resize({ width: options.width ?? event.width, height: options.height ?? event.height });
				}
			}

			for (const event of events) {
				if (isTerminalMouseEvent(event)) {
					// A terminal still in tracking mode from an earlier app can send reports anyway.
					if (!mouse) {
						continue;
					}
					for (const native of translatePointer(event)) {
						dispatch(native);
					}
					continue;
				}
				if (event.type !== 'keydown' && event.type !== 'keyrepeat' && event.type !== 'keyup') {
					continue;
				}
				for (const native of nativeKeyboardEvents(event)) {
					const performDefaultAction = dispatch(native);
					// Raw mode delivers Ctrl+C as a key; its default action is to end the UI.
					if (
						performDefaultAction &&
						native.type === 'keydown' &&
						native.ctrlKey &&
						!native.altKey &&
						native.key === 'c'
					) {
						interrupt.abort();
					}
				}
			}
		}
	}

	const run = async (): Promise<void> => {
		using _ = makeRaw(input);

		await using __ = await withSettings(
			output,
			cursor(false),
			alternateBuffer(),
			...(mouse ? [mouseTracking()] : []),
		);

		if (lifetime.aborted) {
			return;
		}

		const scanning = scanLoop();

		await using ___ = renderLoop();

		await scanning;

		await exit.promise;
	};

	return {
		document,
		main() {
			return running ? running : lifetime.aborted ? Promise.resolve() : (running = run());
		},
	};
}

interface TTYOutput extends Writable {
	columns?: number;
	rows?: number;
}

/** Explicit dimensions win; the rest come from a TTY output, falling back to 80x24. */
function viewport({ output, width, height }: UIOptions): { width: number; height: number } {
	const tty = output as TTYOutput;
	return {
		width: width ?? dimension(tty.columns) ?? 80,
		height: height ?? dimension(tty.rows) ?? 24,
	};
}

function dimension(value: number | undefined): number | undefined {
	return Number.isInteger(value) && value! > 0 ? value : undefined;
}

/** Settle when `reply` does, after the block period, or on abort, whichever comes first. */
async function block(reply: Promise<void>, signal: AbortSignal): Promise<void> {
	const settled = new AbortController();
	const timeout = Promise.withResolvers<void>();
	const timer = setTimeout(timeout.resolve, PROBE_BLOCK_PERIOD);
	signal.addEventListener('abort', () => timeout.resolve(), { once: true, signal: settled.signal });
	try {
		await Promise.race([reply, timeout.promise]);
	} finally {
		clearTimeout(timer);
		settled.abort();
	}
}

function write(stream: Writable, bytes: Uint8Array): Promise<void> {
	const result = Promise.withResolvers<void>();
	stream.write(bytes, (err) => {
		if (err) {
			result.reject(err);
		} else {
			result.resolve();
		}
	});
	return result.promise;
}

async function withSettings(stream: Writable, ...sequence: Setting[]): Promise<AsyncDisposable> {
	const setup = settings(...sequence);
	await write(stream, setup.apply);
	return {
		[Symbol.asyncDispose]() {
			return write(stream, setup.revert);
		},
	};
}
