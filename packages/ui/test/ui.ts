import type { SyncTestTerminalOptions } from '@termless/test';
import { createUI, type UI, type UIOptions } from '../src/terminal/ui.ts';
import { createTestTerminal, type TestTerminal } from './terminal.ts';

export interface TestUI extends AsyncDisposable {
	terminal: TestTerminal;
	document: UI['document'];
	window: UI['window'];
	applyShims: UI['applyShims'];
}

export interface TestUIOptions extends SyncTestTerminalOptions {
	/** Pin the viewport columns instead of following the terminal. */
	width?: number;
	/** Pin the viewport rows instead of following the terminal. */
	height?: number;
	mouse?: boolean;
	renderer?: UIOptions['renderer'];
	layout?: UIOptions['layout'];
	clock?: UIOptions['clock'];
}

/** A running UI and its terminal, owned and disposed together. */
export async function createTestUI(options: TestUIOptions = {}): Promise<TestUI> {
	const {
		cols = 80,
		rows = 24,
		width,
		height,
		mouse,
		renderer,
		clock,
		layout = process.env.UI_ENGINE === 'flex' ? 'flex' : undefined,
		...rest
	} = options;
	const terminal = createTestTerminal({ ...rest, cols, rows });
	const controller = new AbortController();

	try {
		const ui = await createUI({
			input: terminal.input,
			output: terminal.output,
			width,
			height,
			mouse,
			renderer,
			layout,
			clock,
			signal: controller.signal,
		});
		const running = ui.main();
		// Disposal awaits the original task and propagates any rendering failure.
		void running.catch(() => {});

		return {
			terminal,
			document: ui.document,
			window: ui.window,
			applyShims: ui.applyShims,
			async [Symbol.asyncDispose]() {
				controller.abort();
				try {
					await running;
				} finally {
					await terminal[Symbol.asyncDispose]();
				}
			},
		};
	} catch (error) {
		controller.abort();
		await terminal[Symbol.asyncDispose]();
		throw error;
	}
}
