import type { Element, HTMLElement, HTMLFormElement, Node } from '../dom.ts';
import type { CustomStateSet } from '../dom/element-state.ts';
import { getUserAgentStates } from '../dom/element-state.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { inclusiveDescendants } from '../dom/traverse.ts';

/**
 * What a form-associated element shares with its form, shaped like the web's
 * `ElementInternals`. Each built-in form control holds one privately, whose
 * `states` are the ones the user agent writes, such as `checked`.
 * `attachInternals()` can later give a custom element its own, with a second
 * `CustomStateSet` for `:state()`.
 *
 * A control's own state, such as checkedness and dirty flags, stays on the
 * control. Submission values (`setFormValue`) and validity come later.
 */
export class ElementInternals {
	readonly #element: HTMLElement;
	readonly #states: CustomStateSet;

	constructor(element: HTMLElement, { states }: { states: CustomStateSet }) {
		this.#element = element;
		this.#states = states;
	}

	/** The element's form owner. */
	get form(): HTMLFormElement | null {
		return formOwner(this.#element);
	}

	get states(): CustomStateSet {
		return this.#states;
	}

	get [Symbol.toStringTag](): string {
		return 'ElementInternals';
	}
}

const builtInInternals = new WeakMap<HTMLElement, ElementInternals>();

/** The internals a built-in form control holds for itself. */
export function getBuiltInInternals(element: HTMLElement): ElementInternals {
	let internals = builtInInternals.get(element);
	if (!internals) {
		internals = new ElementInternals(element, { states: getUserAgentStates(element) });
		builtInInternals.set(element, internals);
	}
	return internals;
}

function isForm(node: Node | null): node is HTMLFormElement {
	const element = node as Element | null;
	return element?.namespaceURI === HTML_NS && element.localName === 'form';
}

/**
 * The form owner, found when it is asked for: the form that the `form`
 * attribute names, or else the nearest ancestor form. The parser's rule that
 * keeps a control with the form it was parsed in is not modelled.
 * https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#reset-the-form-owner
 */
function formOwner(element: HTMLElement): HTMLFormElement | null {
	const id = element.getAttributeNS(null, 'form');
	if (id !== null && element.isConnected) {
		const named = id === '' ? null : firstWithId(element.getRootNode(), id);
		return isForm(named) ? named : null;
	}
	for (let node = element.parentNode; node; node = node.parentNode) {
		if (isForm(node)) {
			return node;
		}
	}
	return null;
}

/** The first element in tree order under `root` whose ID is `id`. */
function firstWithId(root: Node, id: string): Element | null {
	for (const node of inclusiveDescendants(root)) {
		if (node.nodeType === 1 && (node as Element).id === id) {
			return node as Element;
		}
	}
	return null;
}
