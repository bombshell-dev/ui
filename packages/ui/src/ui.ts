import {
	alternateBuffer,
	createInput,
	createTerm,
	cursor,
	detectTerminal,
	mouseTracking,
	settings,
	type RenderInfo,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type HTMLDocument } from './dom.ts';
import { RenderApi } from './render.ts';
import { Layout } from './layout.ts';
import { asap, type FrameClock } from './frame-clock.ts';
import { createNativeDispatch } from './dispatch.ts';
import { nativeKeyboardEvents, readInput } from './input.ts';
import { createPointerDispatch } from './pointer.ts';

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
}

export async function createUI(options: UIOptions): Promise<UI> {
	const { input, output, signal, clock = asap() } = options;
	let { width, height } = viewport(options);

	const setup = settings(cursor(false), alternateBuffer(), mouseTracking());

	const terminfo = await detectTerminal({ signal });
	const term = await createTerm({ width, height, terminfo });
	const parser = await createInput({ terminfo });
	const interrupt = new AbortController();
	const lifetime = AbortSignal.any([signal, interrupt.signal]);
	const render = new RenderApi({ signal: lifetime, clock });

	const document = createHTMLDocument((nodes) => render.request(nodes));
	const dispatch = createNativeDispatch(document);

	const layout = new Layout(document.documentElement!);

	let running: Promise<void> | undefined = undefined;

	const run = async (): Promise<void> => {
		await write(output, setup.apply);

		let info: RenderInfo | undefined;
		// The renderer sets the terminal's pointer shape from the cursor of the box under the pointer.
		let pointerAt: { x: number; y: number; down: boolean } | undefined;
		// Pointer input targets what is on screen: the boxes of the last rendered frame.
		const pointer = createPointerDispatch(document, (x, y) =>
			info ? layout.hitTest(x, y, info) : null,
		);
		const reading = readInput(input, {
			parser,
			handle: (events) => {
				term.update(events);
				for (const event of events) {
					if (
						event.type === 'mousedown' ||
						event.type === 'mouseup' ||
						event.type === 'mousemove' ||
						event.type === 'wheel'
					) {
						const moved = pointerAt?.x !== event.x || pointerAt?.y !== event.y;
						const down =
							event.type === 'mousedown' || (event.type !== 'mouseup' && pointerAt?.down === true);
						pointerAt = { x: event.x, y: event.y, down };
						pointer(event);
						// A new cell can need a new shape even when the DOM did not change.
						if (moved && term.capabilities.pointerShape) {
							render.request();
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
			},
		});

		const resize = (): void => {
			const next = viewport(options);
			if (next.width === width && next.height === height) return;
			({ width, height } = next);
			// Replays re-run Clay layout, so unchanged subtrees reflow at the new size too.
			term.update([{ type: 'resize', width, height }]);
			render.request();
		};
		output.on('resize', resize);
		try {
			// Replies arrive on the input as capability events, which term.update folds in.
			await write(output, terminfo.probe);
			// The terminal may have changed size between createUI and main.
			resize();
			for await (const changes of render) {
				const ops = [...layout.layout({ changes, info })];
				const result = term.render(ops, { title: document.title, pointer: pointerAt });
				info = result.info;
				await write(output, result.output);
			}
		} finally {
			output.off('resize', resize);
			try {
				if (info) {
					// A frame without a title restores the terminal's own; replay keeps the cells.
					const reset = term.render([...layout.layout({ changes: new Set(), info })]);
					if (reset.output.length > 0) {
						await write(output, reset.output);
					}
				}
			} finally {
				reading[Symbol.dispose]();
				await write(output, setup.revert);
			}
		}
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
