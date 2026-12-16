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
import type { Platform } from './platform.ts';
import { RenderApi } from './render.ts';
import { Layout } from './layout.ts';
import { asap, type FrameClock } from './frame-clock.ts';

export interface UI {
	document: HTMLDocument;
	main(): Promise<void>;
}

/** Defaults come from the platform for the current runtime. */
export interface UIOptions {
	height?: number;
	width?: number;
	input?: Readable;
	output?: Writable;
	/** Stops the UI. Without one, the platform decides, such as SIGINT on Node. */
	signal?: AbortSignal;
	clock?: FrameClock;
}

/** Run a UI on `platform` until `signal` aborts or the platform interrupts it. */
export async function startUI(
	platform: Platform,
	{ signal, clock = asap() }: Pick<UIOptions, 'signal' | 'clock'> = {},
): Promise<UI> {
	const stop = new AbortController();
	const lifetime = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;

	const setup = settings(cursor(false), alternateBuffer());

	const terminfo = await detectTerminal({ signal: lifetime });
	const term = await createTerm({ ...platform.size(), terminfo });
	const render = new RenderApi({ signal: lifetime, clock });

	const document = createHTMLDocument((nodes) => render.request(nodes));

	const layout = new Layout(document.documentElement!);

	let running: Promise<void> | undefined = undefined;

	const run = async (): Promise<void> => {
		await platform.write(setup.apply);

		let info: RenderInfo | undefined;
		try {
			platform.listen(
				{
					resize({ width, height }) {
						term.update([{ type: 'resize', width, height }]);
						render.request();
					},
					interrupt: () => stop.abort(),
				},
				lifetime,
			);

			for await (const changes of render) {
				const ops = [...layout.layout({ changes, info })];
				const result = term.render(ops, { title: document.title });
				info = result.info;
				await platform.write(result.output);
			}
		} finally {
			stop.abort();
			try {
				if (info) {
					// A frame without a title restores the terminal's own; replay keeps the cells.
					const reset = term.render([...layout.layout({ changes: new Set(), info })]);
					if (reset.output.length > 0) {
						await platform.write(reset.output);
					}
				}
			} finally {
				await platform.write(setup.revert);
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
