/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */

import { Node, type Document } from './dom.ts';

export function createWindow(document: Document): Window {
	const window = new Window();
	return Window.init(window, document);
}

export class Window extends EventTarget {
	declare readonly document: Document;

	static init(window: Window, document: Document): Window {
		Object.defineProperty(window, 'document', { get: () => document });
		Object.defineProperty(document, 'defaultView', { get: () => window });
		return window;
	}
}

for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
	Object.defineProperty(
		Window.prototype,
		name,
		Object.getOwnPropertyDescriptor(Node.prototype, name)!,
	);
}
