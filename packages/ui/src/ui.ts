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
	height?: number;
	width?: number;
	input: Readable;
	output: Writable;
	signal: AbortSignal;
	clock?: FrameClock;
}

export async function createUI(options: UIOptions): Promise<UI> {
	const { output, width = 80, height = 24, signal, clock = asap() } = options;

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
				await write(output, result.output);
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
