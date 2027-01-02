/* oxlint-disable bombshell-dev/exported-function-async -- installing globals is synchronous. */

import * as dom from '../dom.ts';
import { DOMParser } from '../parsing/dom-parser.ts';
import { DOMStringMap } from '../dom/attributes/dom-string-map.ts';
import { HTMLCollection } from '../dom/html-collection.ts';
import { NamedNodeMap } from '../dom/attributes/named-node-map.ts';
import { StyleDeclaration } from '../css/style.ts';
import {
	CSSConditionRule,
	CSSContainerRule,
	CSSFontFaceRule,
	CSSGroupingRule,
	CSSImportRule,
	CSSKeyframeRule,
	CSSKeyframesRule,
	CSSLayerBlockRule,
	CSSLayerStatementRule,
	CSSMediaRule,
	CSSNamespaceRule,
	CSSNestedDeclarations,
	CSSPageRule,
	CSSRule,
	CSSRuleList,
	CSSScopeRule,
	CSSStartingStyleRule,
	CSSStyleRule,
	CSSSupportsRule,
} from '../css/css-rules.ts';
import { CSSStyleSheet, MediaList, StyleSheetList } from '../css/style-sheet.ts';
import { MouseEvent, PointerEvent, UIEvent, WheelEvent } from '../events/ui-events.ts';
import { Selection } from './selection.ts';
import { CustomElementRegistry } from './custom-elements.ts';
import { Window } from './window.ts';
import { MediaQueryList, MediaQueryListEvent } from './match-media.ts';

/** Mixins dom.ts exports for its own classes; a window has no interface objects for them. */
const mixins = new Set([
	'ChildNode',
	'Disablable',
	'Focusable',
	'FormControl',
	'KeyboardActivation',
	'ParentNode',
]);

/**
 * The interface objects a window exposes, keyed by their global name: every interface dom.ts
 * exports, so an interface added there becomes a global without a change here, and the ones
 * other modules define.
 */
const interfaces: Record<string, unknown> = {
	...Object.fromEntries(
		Object.entries(dom).filter(([name]) => /^[A-Z]/.test(name) && !mixins.has(name)),
	),
	CSSStyleDeclaration: StyleDeclaration,
	CSSConditionRule,
	CSSContainerRule,
	CSSFontFaceRule,
	CSSGroupingRule,
	CSSImportRule,
	CSSKeyframeRule,
	CSSKeyframesRule,
	CSSLayerBlockRule,
	CSSLayerStatementRule,
	CSSMediaRule,
	CSSNamespaceRule,
	CSSNestedDeclarations,
	CSSPageRule,
	CSSRule,
	CSSRuleList,
	CSSScopeRule,
	CSSStartingStyleRule,
	CSSStyleRule,
	CSSSupportsRule,
	CSSStyleSheet,
	// Events are Node's own, which dom.ts dispatches and extends.
	CustomEvent,
	Event,
	EventTarget,
	CustomElementRegistry,
	DOMParser,
	DOMStringMap,
	HTMLCollection,
	MediaList,
	MediaQueryList,
	MediaQueryListEvent,
	MouseEvent,
	NamedNodeMap,
	PointerEvent,
	Selection,
	StyleSheetList,
	UIEvent,
	WheelEvent,
	Window,
};

// Interface objects are writable, configurable, non-enumerable properties of a window (WebIDL).
for (const [name, value] of Object.entries(interfaces)) {
	Object.defineProperty(Window.prototype, name, { value, writable: true, configurable: true });
}

/**
 * Point `target`'s browser globals at `window` until disposed: `window`, `document`,
 * `requestAnimationFrame`, `cancelAnimationFrame`, `getSelection`, `matchMedia`, `customElements`, and the DOM
 * interface objects. Shims on one target can be disposed in any order: the newest one still applied
 * wins, and disposing the last restores whatever `target` held before. Modules that captured a
 * global keep it.
 */
export function applyShims(window: Window, target: object): Disposable {
	const scope = target as Record<string, unknown>;
	let shims = active.get(scope);
	if (!shims) {
		const original = new Map<string, PropertyDescriptor | undefined>();
		for (const name of names) {
			original.set(name, Object.getOwnPropertyDescriptor(scope, name));
		}
		shims = { original, windows: [] };
		active.set(scope, shims);
	}
	const entry = { window };
	shims.windows.push(entry);
	install(scope, window);

	return {
		[Symbol.dispose]() {
			const { original, windows } = shims;
			const index = windows.indexOf(entry);
			if (index === -1) {
				return;
			}
			windows.splice(index, 1);
			const top = windows.at(-1);
			if (top) {
				// Another shim is still applied: its window takes over, whatever order shims are disposed in.
				install(scope, top.window);
				return;
			}
			for (const [name, descriptor] of original) {
				if (descriptor) {
					Object.defineProperty(scope, name, descriptor);
				} else {
					delete scope[name];
				}
			}
			active.delete(scope);
		},
	};
}

/** The window methods `applyShims` defines, bound to the window. */
const methods = [
	'requestAnimationFrame',
	'cancelAnimationFrame',
	'getSelection',
	'matchMedia',
] as const;

/** The globals `applyShims` defines. */
const names = ['window', 'document', ...methods, 'customElements', ...Object.keys(interfaces)];

/**
 * The shims applied to each target, oldest first, with the globals the target held before the
 * first one. The newest shim's window is the one installed.
 */
const active = new WeakMap<
	object,
	{ original: Map<string, PropertyDescriptor | undefined>; windows: { window: Window }[] }
>();

function install(scope: Record<string, unknown>, window: Window): void {
	function define(name: string, descriptor: PropertyDescriptor): void {
		Object.defineProperty(scope, name, { configurable: true, ...descriptor });
	}
	define('window', { value: window, writable: true });
	define('document', { get: () => window.document });
	for (const name of methods) {
		define(name, { value: window[name].bind(window), writable: true });
	}
	define('customElements', { value: window.customElements, writable: true });
	for (const [name, value] of Object.entries(interfaces)) {
		define(name, { value, writable: true });
	}
}
