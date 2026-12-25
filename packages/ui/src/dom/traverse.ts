/* oxlint-disable bombshell-dev/exported-function-async -- DOM traversal is synchronous. */

import type { Element, Node } from '../dom.ts';

/** Iterate `root` and its descendants in tree order. */
export function* inclusiveDescendants(root: Node): Iterable<Node> {
	const stack = [root];
	for (let node = stack.pop(); node; node = stack.pop()) {
		yield node;
		for (const child of node.childNodes.toReversed()) {
			stack.push(child);
		}
	}
}

/**
 * Iterate nodes in either forward or reverse DOM order starting with
 * `from` and looping around until `from` is encountered again.
 */
export function* traverse(
	from: Node,
	{ backward = false }: { backward?: boolean } = {},
): Iterable<Node> {
	const root = from.getRootNode();

	let current = from;
	do {
		yield current;

		if (backward) {
			const previous: Node | null = current.previousSibling;
			if (!previous && current.parentNode) {
				current = current.parentNode;
			} else {
				current = previous ?? root;
				while (current.lastChild) {
					current = current.lastChild;
				}
			}
		} else if (current.firstChild) {
			current = current.firstChild;
		} else {
			while (!current.nextSibling && current.parentNode) {
				current = current.parentNode;
			}
			current = current.nextSibling ?? root;
		}
	} while (current !== from);
}

/** The first element among `nodes` and their descendants, in tree order, that satisfies `predicate`. */
export function findElement(
	nodes: readonly Node[],
	predicate: (element: Element) => boolean,
): Element | null {
	for (const node of nodes) {
		for (const descendant of inclusiveDescendants(node)) {
			if (descendant.nodeType === 1 && predicate(descendant as Element)) {
				return descendant as Element;
			}
		}
	}
	return null;
}

/** The elements among `nodes` and their descendants, in tree order, that satisfy `predicate`. */
export function findElements(
	nodes: readonly Node[],
	predicate: (element: Element) => boolean,
): Element[] {
	const found: Element[] = [];
	for (const node of nodes) {
		for (const descendant of inclusiveDescendants(node)) {
			if (descendant.nodeType === 1 && predicate(descendant as Element)) {
				found.push(descendant as Element);
			}
		}
	}
	return found;
}
