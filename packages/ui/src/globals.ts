/* oxlint-disable bombshell-dev/exported-function-async -- installing globals is synchronous. */

import {
	Attr,
	CDATASection,
	CharacterData,
	Comment,
	Document,
	DocumentFragment,
	DocumentType,
	DOMImplementation,
	Element,
	FocusEvent,
	HTMLAnchorElement,
	HTMLBodyElement,
	HTMLButtonElement,
	HTMLDetailsElement,
	HTMLDivElement,
	HTMLDocument,
	HTMLElement,
	HTMLFieldSetElement,
	HTMLHeadElement,
	HTMLHtmlElement,
	HTMLIFrameElement,
	HTMLInputElement,
	HTMLLabelElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLParagraphElement,
	HTMLSelectElement,
	HTMLSpanElement,
	HTMLSummaryElement,
	HTMLTemplateElement,
	HTMLTextAreaElement,
	HTMLTitleElement,
	HTMLUnknownElement,
	InputEvent,
	KeyboardEvent,
	Node,
	ProcessingInstruction,
	Text,
	XMLDocument,
} from './dom.ts';
import { DOMParser } from './dom-parser.ts';
import { DOMStringMap } from './dom-string-map.ts';
import { HTMLCollection } from './html-collection.ts';
import { NamedNodeMap } from './named-node-map.ts';
import { StyleDeclaration } from './style.ts';
import { MouseEvent, PointerEvent, UIEvent, WheelEvent } from './ui-events.ts';
import { Window } from './window.ts';

/** The interface objects a window exposes, keyed by their global name. */
const interfaces = {
	Attr,
	CDATASection,
	CharacterData,
	Comment,
	CSSStyleDeclaration: StyleDeclaration,
	Document,
	DocumentFragment,
	DocumentType,
	DOMImplementation,
	DOMParser,
	DOMStringMap,
	Element,
	FocusEvent,
	HTMLAnchorElement,
	HTMLBodyElement,
	HTMLButtonElement,
	HTMLCollection,
	HTMLDetailsElement,
	HTMLDivElement,
	HTMLDocument,
	HTMLElement,
	HTMLFieldSetElement,
	HTMLHeadElement,
	HTMLHtmlElement,
	HTMLIFrameElement,
	HTMLInputElement,
	HTMLLabelElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLParagraphElement,
	HTMLSelectElement,
	HTMLSpanElement,
	HTMLSummaryElement,
	HTMLTemplateElement,
	HTMLTextAreaElement,
	HTMLTitleElement,
	HTMLUnknownElement,
	InputEvent,
	KeyboardEvent,
	MouseEvent,
	NamedNodeMap,
	Node,
	PointerEvent,
	ProcessingInstruction,
	Text,
	UIEvent,
	WheelEvent,
	Window,
	XMLDocument,
};

// Interface objects are writable, configurable, non-enumerable properties of a window (WebIDL).
for (const [name, value] of Object.entries(interfaces)) {
	Object.defineProperty(Window.prototype, name, { value, writable: true, configurable: true });
}

/**
 * Point the browser globals at a UI's window until disposed: `window`, `document`,
 * `requestAnimationFrame`, `cancelAnimationFrame`, and the DOM interface objects.
 *
 * Frameworks such as React, Vue, Solid, and Svelte read these globals instead of the container's
 * document, often when they are first imported, so import them after this call:
 *
 * ```ts
 * const ui = await createUI(options);
 * using _ = globalShims(ui.window);
 * const { mount } = await import('./app.ts');
 * ```
 *
 * Disposing restores whatever the globals held before. Modules that captured a global keep it.
 */
export function globalShims(window: Window): Disposable {
	const scope = globalThis as Record<string, unknown>;
	const previous = new Map<string, PropertyDescriptor | undefined>();

	function define(name: string, descriptor: PropertyDescriptor): void {
		if (!previous.has(name)) {
			previous.set(name, Object.getOwnPropertyDescriptor(scope, name));
		}
		Object.defineProperty(scope, name, { configurable: true, ...descriptor });
	}

	define('window', { value: window, writable: true });
	define('document', { get: () => window.document });
	define('requestAnimationFrame', {
		value: window.requestAnimationFrame.bind(window),
		writable: true,
	});
	define('cancelAnimationFrame', {
		value: window.cancelAnimationFrame.bind(window),
		writable: true,
	});
	for (const [name, value] of Object.entries(interfaces)) {
		define(name, { value, writable: true });
	}

	return {
		[Symbol.dispose]() {
			for (const [name, descriptor] of previous) {
				if (descriptor) {
					Object.defineProperty(scope, name, descriptor);
				} else {
					delete scope[name];
				}
			}
			previous.clear();
		},
	};
}
