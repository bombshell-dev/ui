import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import { createNativeDispatch } from '../../../packages/ui/src/dispatch.ts';
import type { HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement } from '@clack/ui';
import { mount, type AppProps } from './app.ts';

const props: AppProps = {
	tasks: [
		{ id: 1, text: 'render with preact', done: true },
		{ id: 2, text: 'type into an input', done: false },
	],
	notes: 'hello',
};

async function setup(initial: AppProps = props) {
	const ui = await createTestUI({ cols: 40, rows: 10 });
	const { document } = ui;
	const root = document.createElement('div');
	document.documentElement!.appendChild(root);
	const unmount = mount(root, initial);
	const dispatch = createNativeDispatch(document);

	return {
		...ui,
		root,
		unmount,
		lines: () => ui.terminal.screen.getLines().map((line) => line.trimEnd()),
		query<T>(selector: string): T {
			return root.querySelector(selector) as T;
		},
		/** Press a key the way the WPT input adapter does, through native dispatch. */
		press(key: string, modifiers: { shiftKey?: boolean } = {}) {
			dispatch({ type: 'keydown', key, ...modifiers });
			dispatch({ type: 'keyup', key, ...modifiers });
		},
		type(text: string) {
			for (const key of text) {
				this.press(key);
			}
		},
		async [Symbol.asyncDispose]() {
			unmount();
			await ui[Symbol.asyncDispose]();
		},
	} satisfies TestUI & Record<string, unknown>;
}

describe('preact example', () => {
	it('mounts, styles, and paints the initial tree', async () => {
		await using ui = await setup();

		await expect.poll(ui.lines, { timeout: 2000 }).toEqual([
			'tasks · 1 left',
			'new  …',
			// Form controls are not painted; option labels fall through as plain text.
			'allactivedone',
			'showing all',
			' [x] render with preact',
			' [ ] type into an input',
			'notes · 5 chars',
			'',
			'',
			'',
		]);
	});
});
