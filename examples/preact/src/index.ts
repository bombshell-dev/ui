import { createUI, fps } from '@clack/ui';
import { mount } from './app.tsx';
// Run with `node --import @clack/ui/loader`, which loads CSS module scripts, as Node itself can't.
import sheet from './app.css' with { type: 'css' };

const controller = new AbortController();
const ui = await createUI({
	input: process.stdin,
	output: process.stdout,
	signal: controller.signal,
	// Paint at a steady rate, so the event log's fade doesn't redraw as fast as the output drains.
	clock: fps(60),
});

const stop = (): void => controller.abort();
ui.document.adoptedStyleSheets = [sheet];
const root = ui.document.createElement('div');
ui.document.documentElement!.appendChild(root);
const unmount = mount(root, {
	tasks: [
		{ id: 1, text: 'render with preact', done: true },
		{ id: 2, text: 'type into an input', done: false, completesOn: 'input' },
		{ id: 3, text: 'switch tabs', done: false, completesOn: 'tabs' },
		{ id: 4, text: 'demo @clack/ui', done: false },
	],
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
