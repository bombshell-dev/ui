import {
	alternateBuffer,
	colorSchemeTracking,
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
	type RuntimeCapabilities,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type HTMLDocument } from '../dom.ts';
import { createWindow, type Window } from '../window/window.ts';
import { applyShims } from '../window/globals.ts';
import { colorSchemeOfTheme, setColorScheme } from '../window/match-media.ts';
import { RenderApi } from './render.ts';
import { Layout } from '../css/layout.ts';
import { updateAnimationsAndSendEvents } from '../animation/frame.ts';
import { setTerminalColors, styleDocumentOf, type TerminalColors } from '../css/style-document.ts';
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

export interface UI {
	document: HTMLDocument;
	/** The document's `defaultView`: its animation frames run in this UI's render loop. */
	window: Window;
	/**
	 * Point `target`'s browser globals at this UI until disposed: `window`, `document`,
	 * `requestAnimationFrame`, `cancelAnimationFrame`, `getSelection`, `matchMedia`, and the DOM interface objects.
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
	/**
	 * How the first frame waits on the terminal's probe replies, after CSS `font-display`.
	 * `'swap'`, the default, paints at once and paints again as replies change the theme or
	 * color depth. `'block'` holds the first frame until the terminal has answered the probe,
	 * for at most 200 milliseconds, then swaps.
	 */
	probe?: 'swap' | 'block';
}

/**
 * The shortest time between two frames that only advance CSS animations and transitions, in milliseconds: 60 fps,
 * so a running animation doesn't paint as fast as the default `asap()` clock allows.
 */
const ANIMATION_FRAME_PERIOD = 1000 / 60;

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
	const render = new RenderApi({
		signal: lifetime,
		clock,
		// css has no clock: each frame moves its animations and transitions to the frame's time, before the frame's
		// callbacks and layout read the styles they change.
		update: (timestamp) => updateAnimationsAndSendEvents(document, timestamp),
	});

	const document = createHTMLDocument((nodes) => render.request(nodes));
	const window = createWindow({
		document,
		requestAnimationFrame: render.requestAnimationFrame.bind(render),
		cancelAnimationFrame: render.cancelAnimationFrame.bind(render),
	});
	const layout = new Layout(document.documentElement!);
	setTerminalColors(document, terminalColors(term.capabilities));
	// Pointer input targets what is on screen: the boxes of the last rendered frame.
	let info: RenderInfo | undefined = undefined;
	const dispatch = createNativeDispatch(document, {
		elementFromPoint: (x, y) => (info ? layout.elementFromPoint(x, y, info) : null),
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
	// The renderer sets the terminal's pointer shape from the cursor of the box under the pointer.
	let pointerAt: { x: number; y: number; down: boolean } | undefined = undefined;

	let running: Promise<void> | undefined = undefined;
	// Settles at the first probe's fence, when every reply to it has been folded in.
	const probed = Promise.withResolvers<void>();
	// A probe's replies arrive back to back, so while one is unanswered they repaint once, at its
	// fence, or after the block period if the fence never comes.
	let repaint: ReturnType<typeof setTimeout> | undefined = undefined;
	lifetime.addEventListener('abort', () => clearTimeout(repaint), { once: true });

	function repaintForReplies(): void {
		if (fences >= probes) {
			render.request();
		} else {
			repaint ??= setTimeout(flushRepaint, PROBE_BLOCK_PERIOD);
		}
	}

	function flushRepaint(): void {
		if (repaint === undefined) return;
		clearTimeout(repaint);
		repaint = undefined;
		render.request();
	}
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
				if (tty) {
					probes++;
					await write(output, terminfo.probe);
					if (probe === 'block') {
						await block(probed.promise, lifetime);
					}
				}
				const style = styleDocumentOf(document);
				let tick: ReturnType<typeof setTimeout> | undefined;
				lifetime.addEventListener('abort', () => clearTimeout(tick), { once: true });
				for await (const changes of render) {
					// The frame clock's timestamps needn't be on performance's timebase, so the wait to the next
					// animation frame is measured from when this one started.
					const started = performance.now();
					const ops = [...layout.layout({ changes, info })];
					const result = term.render(ops, { title: document.title, pointer: pointerAt });
					info = result.info;
					// The output is a view of tty's memory, which the next update() can overwrite
					// while the stream still holds it, so the stream gets its own copy.
					await write(output, result.output.slice());
					// Keep painting while an animation or transition runs, including one this frame's styles started.
					// A box laid out before it had a size, such as an inset outline, draws right on the next frame.
					if (layout.unmeasured) {
						render.request();
					}
					if (style.animating && tick === undefined) {
						const wait = Math.max(0, started + ANIMATION_FRAME_PERIOD - performance.now());
						tick = setTimeout(() => {
							tick = undefined;
							render.request();
						}, wait);
					}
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
						await write(output, reset.output.slice());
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
			const schemeBefore = term.capabilities.theme.scheme;
			// In-band size reports go through resize() so pinned dimensions hold.
			term.update(events.filter((event) => event.type !== 'resize'));
			const schemeAfter = term.capabilities.theme.scheme;
			if (tty && schemeBefore && schemeAfter !== schemeBefore) {
				// A switch between dark and light reports only the new scheme, and many terminals swap their
				// whole theme with it. Probe again so the colors css has resolved, background, text and
				// palette, follow; the first report has nothing to replace, and an unchanged one would loop.
				probes++;
				await write(output, terminfo.probe);
			}
			if (events.some((event) => event.type === 'capability')) {
				// A new scheme fires `change` at the media query lists it flips.
				const scheme = colorSchemeOfTheme(term.capabilities.theme);
				if (scheme) {
					setColorScheme(window, scheme);
				}
				setTerminalColors(document, terminalColors(term.capabilities));
				// A reply can change how the same tree paints (theme colors and the blends over
				// them, color depth, `@media` and `light-dark()`), and term.update only takes effect
				// on the next render.
				repaintForReplies();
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
					if (++fences === 1) {
						probed.resolve();
					}
					// Every fence ends a batch, even with a later one already sent.
					flushRepaint();
					if (fences === enhancementProbe) {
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
					const moved = pointerAt?.x !== event.x || pointerAt?.y !== event.y;
					const down =
						event.type === 'mousedown' || (event.type !== 'mouseup' && pointerAt?.down === true);
					pointerAt = { x: event.x, y: event.y, down };
					for (const native of translatePointer(event)) {
						dispatch(native);
					}
					// A new cell can need a new shape even when the DOM did not change.
					if (moved && term.capabilities.pointerShape) {
						render.request();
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
		}
	}

	const run = async (): Promise<void> => {
		using _ = makeRaw(input);

		await using __ = await withSettings(output, terminalSettings({ mouse }));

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

/** The terminal settings a running UI applies, and reverts when it ends. */
export function terminalSettings({ mouse }: { mouse: boolean }): Setting {
	return settings(
		cursor(false),
		alternateBuffer(),
		// Each switch between dark and light arrives as a `color-scheme` capability event.
		colorSchemeTracking(),
		...(mouse ? [mouseTracking()] : []),
	);
}

async function withSettings(stream: Writable, setup: Setting): Promise<AsyncDisposable> {
	await write(stream, setup.apply);
	return {
		[Symbol.asyncDispose]() {
			return write(stream, setup.revert);
		},
	};
}

/**
 * The theme colors css and the UA sheet use, once tty can draw them in truecolor. The background and text color go
 * together, once the terminal reports both: the background is what a translucent fill blends over and focused
 * controls draw their text in, and the text color is what translucent ink mixes from and focused controls fill
 * with. Each palette entry goes as soon as it is reported; css resolves that `-ansi-*` color to it, which a terminal
 * without truecolor would only approximate.
 */
function terminalColors({
	trueColor,
	theme: { background, foreground, palette },
}: RuntimeCapabilities): TerminalColors {
	if (!trueColor) {
		return {};
	}
	return background && foreground ? { background, foreground, palette } : { palette };
}
