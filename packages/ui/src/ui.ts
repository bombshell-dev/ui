import {
	alternateBuffer,
	createInput,
	createTerm,
	cursor,
	detectTerminal,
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
import { nativeKeyboardEvents, useRaw, useTerminalEvents } from './input.ts';

export interface UI {
	document: HTMLDocument;
	main(): Promise<void>;
}

export interface UIOptions {
	height?: number;
	width?: number;
	/** Read from `main()` until it ends; a TTY is put into raw mode meanwhile. */
	input: Readable;
	output: Writable;
	/** Ends the UI. An unhandled Ctrl+C also ends it, without aborting this signal. */
	signal: AbortSignal;
	clock?: FrameClock;
}

export async function createUI(options: UIOptions): Promise<UI> {
	const { input, output, width = 80, height = 24, signal, clock = asap() } = options;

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
	const exit = Promise.withResolvers<void>();

	function renderLoop() {
		let info: RenderInfo | undefined = undefined;
		(async function start() {
			try {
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
		for await (const events of useTerminalEvents({ parser, readable: input, signal: lifetime })) {
			term.update(events);

			for (const event of events) {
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
		using _ = useRaw(input);

		await using __ = await withSettings(output, cursor(false), alternateBuffer());

		await using ___ = renderLoop();

		await scanLoop();

		await exit.promise;
	};

	return {
		document,
		main() {
			return running ? running : lifetime.aborted ? Promise.resolve() : (running = run());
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

async function withSettings(stream: Writable, ...sequence: Setting[]): Promise<AsyncDisposable> {
	const setup = settings(...sequence);
	await write(stream, setup.apply);
	return {
		[Symbol.asyncDispose]() {
			return write(stream, setup.revert);
		},
	};
}
