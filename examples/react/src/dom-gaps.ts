import { Document, Window } from '@clack/ui';

// SPIKE: gaps react-dom still hits once `ui.applyShims` provides the window and document.
// - It probes `'oninput' in document` as it loads; without `on*` handler properties it falls back
//   to an IE9 polyfill that calls `attachEvent`.
// - It calls `window.getSelection()` on every key event whose target has no `selectionStart`
//   (buttons, selects, textareas).
Object.defineProperty(Document.prototype, 'oninput', {
	value: null,
	writable: true,
	configurable: true,
});
Object.defineProperty(Window.prototype, 'getSelection', {
	value: () => ({ anchorNode: null, anchorOffset: 0, focusNode: null, focusOffset: 0 }),
	writable: true,
	configurable: true,
});
