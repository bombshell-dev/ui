import {
	alternateBuffer,
	createTerm,
	cursor,
	detectTerminal,
	settings,
	type BoundingBox,
	type RenderInfo,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type Element, type HTMLDocument } from './dom.ts';
import { RenderApi } from './render.ts';
import { Layout } from './layout.ts';
import { asap, type FrameClock } from './frame-clock.ts';

export interface UI {
	document: HTMLDocument;
	main(): Promise<void>;
}

export interface UIOptions {
	height?: number;
	width?: number;
	input: Readable;
	output: Writable;
	signal: AbortSignal;
	clock?: FrameClock;
	/** Extensions run in registration order for each rendered frame. */
	extensions?: readonly UIExtension[];
}

/** An optional observer of completed layouts, local to one UI. */
export interface UIExtension {
	/**
	 * Read the shared frame synchronously, without mutating the document.
	 * UI appends returned bytes in order and writes the complete frame once.
	 * Throwing stops the remaining hooks and rejects main() after cleanup.
	 */
	onRender?(frame: RenderFrame): Uint8Array | void;
}

/** The document is live. Read it and its geometry during the synchronous hook. */
export interface RenderFrame {
	readonly document: HTMLDocument;
	readonly width: number;
	readonly height: number;
	/** Undefined for elements without their own rendered box, such as inline spans. */
	bounds(element: Element): Readonly<BoundingBox> | undefined;
}

export async function createUI(options: UIOptions): Promise<UI> {
	const { output, width = 80, height = 24, signal, clock = asap() } = options;
	const extensions = options.extensions?.slice();

	const setup = settings(cursor(false), alternateBuffer());

	const terminfo = await detectTerminal({ signal });
	const term = await createTerm({ width, height, terminfo });
	const render = new RenderApi({ signal, clock });

	const document = createHTMLDocument((nodes) => render.request(nodes));

	const layout = new Layout(document.documentElement!);

	let running: Promise<void> | undefined = undefined;

	const run = async (): Promise<void> => {
		await write(output, setup.apply);

		let info: RenderInfo | undefined;
		try {
			for await (const changes of render) {
				const ops = [...layout.layout({ changes, info })];
				const result = term.render(ops, { title: document.title });
				info = result.info;
				let bytes = result.output;
				if (extensions?.length) {
					const frame: RenderFrame = {
						document,
						width,
						height,
						bounds: (element) => layout.bounds(element, result.info),
					};
					const chunks = [bytes];
					for (const extension of extensions) {
						const extra = extension.onRender?.(frame);
						if (extra?.length) chunks.push(extra);
					}
					if (chunks.length > 1) bytes = Buffer.concat(chunks);
				}
				await write(output, bytes);
			}
		} finally {
			try {
				if (info) {
					// A frame without a title restores the terminal's own; replay keeps the cells.
					const reset = term.render([...layout.layout({ changes: new Set(), info })]);
					if (reset.output.length > 0) {
						await write(output, reset.output);
					}
				}
			} finally {
				await write(output, setup.revert);
			}
		}
	};

	return {
		document,
		main() {
			return running ? running : signal.aborted ? Promise.resolve() : (running = run());
		},
	};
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
