import {
	alternateBuffer,
	createInput,
	createTerm,
	cursor,
	detectTerminal,
	mouseTracking,
	progressiveInput,
	settings,
	type KittyKeyboardFlag,
	type RenderInfo,
	type Setting,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type HTMLDocument } from '../dom.ts';
import { createWindow, type Window } from '../window/window.ts';
import { applyShims } from '../window/globals.ts';
import { RenderApi } from './render.ts';
import { Layout } from '../css/layout.ts';
import { createEngineTerm, type LayoutModel } from './engine-term.ts';
import { asap, type FrameClock } from './frame-clock.ts';
import { createNativeDispatch } from '../events/native-dispatch.ts';
import {
	createKeyboardTranslator,
	createPointerTranslator,
	isTerminalMouseEvent,
	makeRaw,
	onTerminalEvents,
} from './terminal-input.ts';

/**
 * Kitty keyboard enhancements to ask for: disambiguate (1), event types (2), all keys as escape
 * codes (8) and associated text (16). Enter, Tab and Backspace report releases only with 8, and
 * with 8 a press names its unshifted key, so 16 is what still says that Shift+A typed `A`.
 */
const keyboardEnhancements = progressiveInput(0b11011);
const releaseFlags: KittyKeyboardFlag[] = [
	'report-event-types',
	'report-all-keys-as-escape-codes',
	'report-associated-text',
];

const COLOR_QUERY = Buffer.from('\x1b]10;?\x1b\\\x1b]11;?\x1b\\');

export interface UI {
	document: HTMLDocument;
	/** The document's `defaultView`: its animation frames run in this UI's render loop. */
	window: Window;
	/**
	 * Point `target`'s browser globals at this UI until disposed: `window`, `document`,
	 * `requestAnimationFrame`, `cancelAnimationFrame`, `getSelection`, and the DOM interface objects.
	 *
	 * Frameworks such as React, Vue, Solid, and Svelte read these globals instead of the
	 * container's document, often when they are first imported, so import them afterwards:
	 *
	 * ```ts
	 * const ui = await createUI(options);
	 * using _ = ui.applyShims(globalThis);
	 * const { mount } = await import('./app.ts');
	 * ```
	 *
	 * Shims can be disposed in any order: the newest one still applied wins, and disposing the last
	 * restores whatever `target` held before. Modules that captured a global keep it.
	 */
	applyShims(target: object): Disposable;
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
	/** Defaults to the merged engine when it is there. */
	renderer?: 'tty' | 'engine';
	/** How the merged engine lays the document out. Defaults to `css`. tty has only `flex`. */
	layout?: LayoutModel;
}

export async function createUI(options: UIOptions): Promise<UI> {
	const {
		input,
		output,
		signal,
		clock = asap(),
		mouse = true,
		renderer,
		layout: model = 'css',
	} = options;
	let { width, height } = viewport(options);

	const terminfo = await detectTerminal({ signal });
	const term = await createTerm({ width, height, terminfo });
	const parser = await createInput({ terminfo });
	const interrupt = new AbortController();
	const lifetime = AbortSignal.any([signal, interrupt.signal]);
	const render = new RenderApi({ signal: lifetime, clock });

	const document = createHTMLDocument((nodes) => render.request(nodes));
	const window = createWindow({
		document,
		requestAnimationFrame: render.requestAnimationFrame.bind(render),
		cancelAnimationFrame: render.cancelAnimationFrame.bind(render),
	});
	const engine =
		renderer === 'tty' ? undefined : createEngineTerm(document, { width, height, terminfo, model });
	const layout = new Layout(document.documentElement!);
	// Pointer input targets what is on screen: the boxes of the last rendered frame.
	let info: RenderInfo | undefined = undefined;
	const dispatch = createNativeDispatch(document, {
		elementFromPoint: (x, y) =>
			engine ? engine.elementFromPoint(x, y) : info ? layout.elementFromPoint(x, y, info) : null,
	});
	const translatePointer = createPointerTranslator();
	const translateKey = createKeyboardTranslator();
	const tty = (input as { isTTY?: boolean }).isTTY === true;

	// Probe batches written so far, and fences received: the fence for batch n is the n-th.
	let probes = 0;
	let fences = 0;
	// The batch that reports which pushed enhancements the terminal honours.
	let enhancementProbe: number | undefined = undefined;
	let enhanced = false;
	let declined = false;

	let running: Promise<void> | undefined = undefined;
	const exit = Promise.withResolvers<void>();

	/** Lay out again at a new size; replays re-run Clay layout, so unchanged subtrees reflow too. */
	function resize(next: { width: number; height: number }): void {
		if (next.width === width && next.height === height) return;
		({ width, height } = next);
		term.update([{ type: 'resize', width, height }]);
		engine?.resize({ width, height });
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
				if (tty) {
					probes++;
					await write(output, terminfo.probe);
				}
				for await (const changes of render) {
					if (engine) {
						await write(output, engine.render(document.title || null, changes));
						if (engine.animating) {
							render.request();
						}
						continue;
					}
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
				if (engine?.drawn) {
					const reset = engine.render(null);
					if (reset.length > 0) {
						await write(output, reset);
					}
				} else if (info) {
					// A frame without a title restores the terminal's own; replay keeps the cells.
					const reset = term.render([...layout.layout({ changes: new Set(), info })]);
					if (reset.output.length > 0) {
						await write(output, reset.output);
					}
				}
			},
		};
	}

	let asked = false;
	/** Asks again for the colors a terminal was too early to report, as one whose tab is hidden is. */
	async function askColors(): Promise<void> {
		if (tty && engine && !engine.themed && !asked) {
			asked = true;
			await write(output, COLOR_QUERY);
		}
	}

	async function scanLoop() {
		if (lifetime.aborted) {
			return;
		}
		for await (const events of onTerminalEvents({ parser, readable: input, signal: lifetime })) {
			// In-band size reports go through resize() so pinned dimensions hold.
			term.update(events.filter((event) => event.type !== 'resize'));
			if (engine?.update(events)) {
				render.request();
			}
			for (const event of events) {
				if (event.type === 'resize') {
					resize({ width: options.width ?? event.width, height: options.height ?? event.height });
				}
			}

			for (const event of events) {
				if (event.type === 'capability' && event.key === 'kitty-keyboard') {
					if (event.value && tty && !enhanced && !declined) {
						// Probe again: its reply says which of the pushed flags the terminal honours.
						enhanced = true;
						enhancementProbe = ++probes;
						await write(output, Buffer.concat([keyboardEnhancements.apply, terminfo.probe]));
					}
					continue;
				}
				if (event.type === 'probe-complete') {
					if (++fences === enhancementProbe) {
						const flags = term.capabilities.kittyKeyboardFlags;
						if (releaseFlags.every((flag) => flags.includes(flag))) {
							translateKey.reportReleases();
						} else {
							// Without all three, keys could lose their releases or their typed text.
							enhanced = false;
							declined = true;
							await write(output, keyboardEnhancements.revert);
						}
					}
					continue;
				}
				if (isTerminalMouseEvent(event)) {
					// A terminal still in tracking mode from an earlier app can send reports anyway.
					if (!mouse) {
						continue;
					}
					for (const native of translatePointer(event)) {
						engine?.pointer(native);
						dispatch(native);
					}
					continue;
				}
				if (event.type !== 'keydown' && event.type !== 'keyrepeat' && event.type !== 'keyup') {
					continue;
				}
				for (const native of translateKey(event)) {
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
			// A key or the pointer shows that the terminal is there to answer. After the last one, nobody would read it.
			if (!lifetime.aborted && events.some((event) => /^(key|mouse|wheel)/.test(event.type))) {
				await askColors();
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

		// Pops the keyboard enhancements before the terminal settings are restored.
		await using ____ = {
			async [Symbol.asyncDispose]() {
				if (enhanced) {
					enhanced = false;
					await write(output, keyboardEnhancements.revert);
				}
			},
		};

		const scanning = scanLoop();

		await using ___ = renderLoop();

		await scanning;

		await exit.promise;
	};

	return {
		document,
		window,
		applyShims: (target) => applyShims(window, target),
		main() {
			if (!running && lifetime.aborted) {
				return Promise.resolve();
			}
			running ??= run();
			return running;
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

function write(stream: Writable, bytes: Uint8Array): Promise<void> {
	return new Promise((resolve, reject) => {
		stream.write(bytes, (error) => {
			if (error) {
				reject(error);
			} else {
				resolve();
			}
		});
	});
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
