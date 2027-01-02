/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */

import { Element, inheritNodeEventTarget, type Document } from '../dom.ts';
import type { Selection } from './selection.ts';
import { CustomElementRegistry } from './custom-elements.ts';
import { mediaEnvironment, type MediaQueryList } from './match-media.ts';
import { getComputedStyle } from '../css/computed-style.ts';
import type { StyleDeclaration } from '../css/style.ts';
import type { RequestAnimationFrame } from '../terminal/render.ts';
import {
	defineEventHandlers,
	globalEventHandlers,
	type GlobalEventHandlers,
} from '../events/event-handlers.ts';

export interface WindowOptions extends RequestAnimationFrame {
	document: Document;
}

export function createWindow(options: WindowOptions): Window {
	const window = new Window();
	return Window.init(window, options);
}

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class Window extends EventTarget implements RequestAnimationFrame {
	declare readonly document: Document;
	declare requestAnimationFrame: RequestAnimationFrame['requestAnimationFrame'];
	declare cancelAnimationFrame: RequestAnimationFrame['cancelAnimationFrame'];

	readonly customElements = new CustomElementRegistry();

	getSelection(): Selection | null {
		return this.document.getSelection();
	}

	/** A live result for a media query, such as `(prefers-color-scheme: dark)`, in this terminal. */
	matchMedia(query: string): MediaQueryList {
		if (arguments.length === 0) {
			throw new TypeError('matchMedia requires a query');
		}
		return mediaEnvironment(this).matchMedia(String(query));
	}

	/**
	 * The resolved style of `element`, or of its `pseudoElement`, as a read-only declaration that follows the
	 * element's style as it changes.
	 */
	getComputedStyle(element: Element, pseudoElement?: string | null): StyleDeclaration {
		if (arguments.length === 0) {
			throw new TypeError('getComputedStyle requires an element');
		}
		if (!(element instanceof Element)) {
			throw new TypeError('getComputedStyle requires an Element');
		}
		return getComputedStyle(element, pseudoElement);
	}

	static init(window: unknown, options: WindowOptions): Window {
		const { document, requestAnimationFrame, cancelAnimationFrame } = options;
		Object.defineProperty(window, 'requestAnimationFrame', { get: () => requestAnimationFrame });
		Object.defineProperty(window, 'cancelAnimationFrame', { get: () => cancelAnimationFrame });
		Object.defineProperty(window, 'document', { get: () => document });
		Object.defineProperty(document, 'defaultView', { get: () => window });
		return window as Window;
	}
}

inheritNodeEventTarget(Window.prototype);

// Types the on* accessors defined below.
export interface Window extends GlobalEventHandlers {}

defineEventHandlers(Window.prototype, globalEventHandlers);
