import { createUI, globalShims } from '@clack/ui';

const controller = new AbortController();
const ui = await createUI({
	height: 12,
	input: process.stdin,
	output: process.stdout,
	signal: controller.signal,
});

// Node 22 has no `using` declarations, so the shims are disposed in `finally`.
const shims = globalShims(ui.window);
// The app reads the globals as it loads, so it is imported after they point at this UI.
const { mount } = await import('./app.ts');

const stop = (): void => controller.abort();
const root = ui.document.createElement('div');
ui.document.documentElement!.appendChild(root);
const unmount = mount(root, {
	tasks: [
		{ id: 1, text: 'render with react', done: true },
		{ id: 2, text: 'type into an input', done: false },
		{ id: 3, text: 'toggle a checkbox', done: false },
	],
	notes: 'click a row to toggle it · Ctrl+C quits',
});

try {
	// createUI reads stdin while main runs; an unhandled Ctrl+C ends it.
	process.stdin.once('end', stop);
	await ui.main();
} finally {
	unmount();
	// React flushes passive effects on a scheduler task that reads `window.event`.
	await new Promise((resolve) => setImmediate(resolve));
	shims[Symbol.dispose]();
	controller.abort();
	process.stdin.off('end', stop);
}
