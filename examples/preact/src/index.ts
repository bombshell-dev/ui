import { createUI } from '@clack/ui';
import { mount } from './app.ts';

const controller = new AbortController();
const ui = await createUI({
	height: 12,
	input: process.stdin,
	output: process.stdout,
	signal: controller.signal,
});

const stop = (): void => controller.abort();
const root = ui.document.createElement('div');
ui.document.documentElement!.appendChild(root);
const unmount = mount(root, {
	tasks: [
		{ id: 1, text: 'render with preact', done: true },
		{ id: 2, text: 'type into an input', done: false },
		{ id: 3, text: 'toggle a checkbox', done: false },
	],
	notes: 'Tab to the input, type, Enter to add; Ctrl+C to quit',
});

try {
	// createUI reads stdin while main runs; an unhandled Ctrl+C ends it.
	process.stdin.once('end', stop);
	await ui.main();
} finally {
	unmount();
	controller.abort();
	process.stdin.off('end', stop);
}
