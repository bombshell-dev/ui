import { createUI, fps } from '@clack/ui';

const controller = new AbortController();
const ui = await createUI({
	input: process.stdin,
	output: process.stdout,
	signal: controller.signal,
	// Paint at a steady rate, so the event log's fade doesn't redraw as fast as the output drains.
	clock: fps(60),
});

// Node 22 has no `using` declarations, so the shims are disposed in `finally`.
const shims = ui.applyShims(globalThis);
// The app reads the globals as it loads, so it is imported after they point at this UI.
const { mount } = await import('./app.ts');

const stop = (): void => controller.abort();
const root = ui.document.createElement('div');
ui.document.documentElement!.appendChild(root);
const unmount = mount(root, {
	tasks: [
		{ id: 1, text: 'render with react', done: true },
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
	// React flushes passive effects on a scheduler task that reads `window.event`.
	await new Promise((resolve) => setImmediate(resolve));
	shims[Symbol.dispose]();
	controller.abort();
	process.stdin.off('end', stop);
}
