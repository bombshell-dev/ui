/* oxlint-disable bombshell-dev/exported-function-async -- DOM traversal is synchronous. */

import type { Node } from './dom.ts';

/**
 * Iterate nodes in either forward or reverse DOM order starting with
 * `from` and looping around until `from` is encountered again.
 */
export function* traverse(
	from: Node,
	{ backward = false }: { backward?: boolean } = {},
): Iterable<Node> {
	let root = from;
	while (root.parentNode) {
		root = root.parentNode;
	}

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
