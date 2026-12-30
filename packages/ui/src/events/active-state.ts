import { type Document, Element, HTMLLabelElement, type Node } from '../dom.ts';
import { getUserAgentStates } from '../dom/element-state.ts';
import { registerSteps } from '../dom/steps.ts';

/** What is pressing an element: the pointer's primary button, or a held Space on the focused one. */
export type ActivationSource = 'pointer' | 'keyboard';

/** The element each source is pressing, per document. */
const pressed = new WeakMap<Document, Map<ActivationSource, Element>>();

/**
 * Mark `element` as being activated by `source`, or clear that source with null. `:active` matches
 * what is being activated and the control of an active label, and for a pointer press, the pressed
 * element's ancestors too.
 * https://html.spec.whatwg.org/multipage/semantics-other.html#selector-active
 */
export function setBeingActivated(
	document: Document,
	{ source, element }: { source: ActivationSource; element: Element | null },
): void {
	let sources = pressed.get(document);
	if (!sources) {
		sources = new Map();
		pressed.set(document, sources);
	}
	if (element) {
		sources.set(source, element);
	} else if (!sources.delete(source)) {
		return;
	}
	update(document, sources);
}

/** The element `source` is pressing in `document`, if any. */
export function beingActivated(document: Document, source: ActivationSource): Element | null {
	return pressed.get(document)?.get(source) ?? null;
}

function update(document: Document, sources: Map<ActivationSource, Element>): void {
	const next = new Set<Element>();
	for (const [source, element] of sources) {
		// A held key activates only its element, as Chrome and Firefox do, though the spec's "being
		// activated" would reach its ancestors too; a pointer press reaches its ancestors.
		if (source === 'keyboard') {
			next.add(element);
			continue;
		}
		for (let node: Element | null = element; node; node = node.parentElement) {
			next.add(node);
			const control = node instanceof HTMLLabelElement ? node.control : null;
			if (control) {
				next.add(control);
			}
		}
	}
	for (const element of activeElements(document)) {
		if (!next.has(element)) {
			getUserAgentStates(element).delete('active');
		}
	}
	for (const element of next) {
		getUserAgentStates(element).add('active');
	}
	active.set(document, next);
}

const active = new WeakMap<Document, Set<Element>>();

function activeElements(document: Document): Set<Element> {
	return active.get(document) ?? new Set();
}

registerSteps({
	// A removed subtree is no longer being pressed. A pointer press moves up to the parent it was removed
	// from, which the pointer is still over, as browsers keep its ancestors :active.
	removed(node: Node, parent: Node) {
		const document = node.ownerDocument;
		const sources = document ? pressed.get(document) : undefined;
		if (!document || !sources) {
			return;
		}
		for (const [source, element] of sources) {
			if (!node.contains(element)) {
				continue;
			}
			if (source === 'pointer' && parent instanceof Element) {
				sources.set(source, parent);
			} else {
				sources.delete(source);
			}
		}
		update(document, sources);
	},
});
