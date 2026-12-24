import {
	Document,
	DocumentFragment,
	Element,
	HTMLInputElement,
	type Node,
	radioGroupChanged,
} from '../dom.ts';
import { inclusiveDescendants } from '../dom/traverse.ts';

/**
 * The radio buttons in `input`'s group: same name, same form owner, in the same tree.
 * https://html.spec.whatwg.org/multipage/input.html#radio-button-group
 */
export function radioGroup(input: HTMLInputElement): HTMLInputElement[] {
	const name = input.getAttributeNS(null, 'name');
	if (!name) {
		return [];
	}
	const root = input.getRootNode();
	if (!(root instanceof Document || root instanceof DocumentFragment || root instanceof Element)) {
		return [];
	}
	return [...root.querySelectorAll('input')].filter(
		(other): other is HTMLInputElement =>
			other instanceof HTMLInputElement &&
			other.type === 'radio' &&
			other.getAttributeNS(null, 'name') === name &&
			other.form === input.form,
	);
}

/** Nodes that have held a checked radio button, so that inserting any other tree skips the search for one. */
const radioTrees = new WeakSet<Node>();

/** Marks `node` and its ancestors. A marked node's ancestors are already marked. */
export function markRadioTree(node: Node): void {
	for (let current: Node | null = node; current; current = current.parentNode) {
		if (radioTrees.has(current)) {
			return;
		}
		radioTrees.add(current);
	}
}

/** Run after `node` is inserted: each checked radio button in it unchecks the rest of its group, in tree order. */
export function radiosInserted(node: Node): void {
	if (!radioTrees.has(node)) {
		return;
	}
	markRadioTree(node.parentNode!);
	for (const descendant of inclusiveDescendants(node)) {
		if (descendant instanceof HTMLInputElement) {
			radioGroupChanged(descendant);
		}
	}
}
