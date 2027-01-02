import { createUI, fps } from '@clack/ui';
// Run with `node --import @clack/ui/loader`, which loads CSS module scripts, as Node itself can't. The stylesheet is
// the Preact example's: both render the same markup.
import sheet from '../../preact/src/app.css' with { type: 'css' };

const controller = new AbortController();
const ui = await createUI({
	input: process.stdin,
	output: process.stdout,
	signal: controller.signal,
	// Paint at a steady rate, so the event log's fade doesn't redraw as fast as the output drains.
	clock: fps(60),
});

// React reads `window` and `document` as it loads, so the app is imported once they point at this UI. Node 22 has no
// `using` declarations, so the shims are disposed in `finally`.
const shims = ui.applyShims(globalThis);
const { mount } = await import('./app.tsx');

const stop = (): void => controller.abort();
ui.document.adoptedStyleSheets = [sheet];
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
	// React flushes passive effects on a scheduler task after unmounting, and those still read the globals.
	await new Promise((resolve) => setImmediate(resolve));
	shims[Symbol.dispose]();
	controller.abort();
	process.stdin.off('end', stop);
}
