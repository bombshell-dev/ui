import { DOMParser } from '@clack/ui';

// SPIKE: react-dom decides at import time whether it runs in a browser. Without a global
// `window.document.createElement` it sets `canUseDOM = false` and falls back to an IE9 input
// polyfill that calls `attachEvent`. It also reads `window.event` for update priority and
// `window.HTMLIFrameElement` when restoring focus, and `window.getSelection()` on every key
// event whose target has no `selectionStart` (buttons, selects, textareas). @clack/ui installs no globals, and its
// documents expose no `on*` handler properties, which react-dom probes with `'oninput' in document`.
const document = new DOMParser().parseFromString('', 'text/html');
Object.defineProperty(document, 'oninput', { value: null, writable: true });
Object.assign(globalThis, {
	window: {
		document,
		event: undefined,
		HTMLIFrameElement: class {},
		getSelection: () => ({ anchorNode: null, anchorOffset: 0, focusNode: null, focusOffset: 0 }),
	},
	document,
});
