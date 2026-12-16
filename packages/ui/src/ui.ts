import {
	alternateBuffer,
	createTerm,
	cursor,
	detectTerminal,
	settings,
	type RenderInfo,
} from '@bomb.sh/tty';
import type { Readable, Writable } from 'node:stream';
import { createHTMLDocument, type HTMLDocument } from './dom.ts';
import { RenderApi } from './render.ts';
import { Layout } from './layout.ts';
import { asap, type FrameClock } from './frame-clock.ts';

export interface UI {
	document: HTMLDocument;
	main(): Promise<void>;
}

export interface UIOptions {
	/** Viewport rows. Defaults to the output terminal's rows, following resizes. */
	height?: number;
	/** Viewport columns. Defaults to the output terminal's columns, following resizes. */
	width?: number;
	input: Readable;
	output: Writable;
	signal: AbortSignal;
	clock?: FrameClock;
}

export async function createUI(options: UIOptions): Promise<UI> {
	const { output, signal, clock = asap() } = options;
	let { width, height } = viewport(options);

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
			// The terminal may have changed size between createUI and main.
			resize();
			for await (const changes of render) {
				const ops = [...layout.layout({ changes, info })];
				const result = term.render(ops, { title: document.title });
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
