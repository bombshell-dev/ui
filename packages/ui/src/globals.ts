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
	HTMLAudioElement,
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
	HTMLMediaElement,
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
	HTMLVideoElement,
	InputEvent,
	KeyboardEvent,
	Node,
	ProcessingInstruction,
	SVGElement,
	Text,
	XMLDocument,
} from './dom.ts';
import { DOMParser } from './dom-parser.ts';
import { DOMStringMap } from './dom-string-map.ts';
import { HTMLCollection } from './html-collection.ts';
import { NamedNodeMap } from './named-node-map.ts';
import { StyleDeclaration } from './style.ts';
import { MouseEvent, PointerEvent, UIEvent, WheelEvent } from './ui-events.ts';
import { MutationObserver, MutationRecord } from './mutation-observer.ts';
import { Selection } from './selection.ts';
import { CustomElementRegistry } from './custom-elements.ts';
import { DOMTokenList } from './dom-token-list.ts';
import { NodeFilter, TreeWalker } from './traversal.ts';
import { Window } from './window.ts';

/** The interface objects a window exposes, keyed by their global name. */
const interfaces = {
	Attr,
	CDATASection,
	CharacterData,
	Comment,
	CSSStyleDeclaration: StyleDeclaration,
	CustomElementRegistry,
	Document,
	DocumentFragment,
	DocumentType,
	DOMImplementation,
	DOMParser,
	DOMStringMap,
	DOMTokenList,
	Element,
	FocusEvent,
	HTMLAnchorElement,
	HTMLAudioElement,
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
	HTMLMediaElement,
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
	HTMLVideoElement,
	InputEvent,
	KeyboardEvent,
	MouseEvent,
	MutationObserver,
	MutationRecord,
	NamedNodeMap,
	Node,
	NodeFilter,
	PointerEvent,
	ProcessingInstruction,
	Selection,
	SVGElement,
	Text,
	TreeWalker,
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
 * Point `target`'s browser globals at `window` until disposed: `window`, `document`,
 * `requestAnimationFrame`, `cancelAnimationFrame`, `getSelection`, `customElements`, and the DOM
 * interface objects. Disposing
 * restores whatever `target` held before; modules that captured a global keep it.
 */
export function applyShims(window: Window, target: object): Disposable {
	const scope = target as Record<string, unknown>;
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
	define('getSelection', { value: window.getSelection.bind(window), writable: true });
	define('customElements', { value: window.customElements, writable: true });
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
