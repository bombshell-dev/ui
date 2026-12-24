import { type Document, DocumentFragment, Node } from '../dom.ts';
import { queueMutationRecord, withoutMutationRecords } from './mutation-observer.ts';

export function assertNotAncestor(node: Node, parent: Node): void {
	for (let current: Node | null = parent; current; current = current.parentNode) {
		if (current === node) {
			throw new DOMException(
				'cannot add an ancestor Node to its descendant',
				'HierarchyRequestError',
			);
		}
	}
}

/** Convert nodes and strings into one node, as the ParentNode and ChildNode methods take them. */
export function convertNodesIntoNode(document: Document, nodes: (Node | string)[]): Node {
	const converted = nodes.map((node) =>
		node instanceof Node ? node : document.createTextNode(`${node}`),
	);
	if (converted.length === 1) {
		return converted[0]!;
	}
	const fragment = document.createDocumentFragment();
	for (const node of converted) {
		fragment.appendChild(node);
	}
	return fragment;
}

/** Replace all children with `node`, queueing one record for the removed and added nodes. */
export function replaceAll(parent: Node, node: Node | null): void {
	if (node) {
		assertNotAncestor(node, parent);
	}
	const removedNodes = parent.childNodes.slice();
	const addedNodes =
		node instanceof DocumentFragment ? node.childNodes.slice() : node ? [node] : [];
	if (node instanceof DocumentFragment) {
		if (addedNodes.length > 0) {
			queueMutationRecord({ type: 'childList', target: node, removedNodes: addedNodes });
		}
	} else if (node?.parentNode && node.parentNode !== parent) {
		// The node leaves another parent first, with a record there. Leaving `parent` itself is part
		// of this record instead (whatwg/dom#814).
		node.parentNode.removeChild(node);
	}
	withoutMutationRecords(() => {
		while (parent.firstChild) {
			parent.removeChild(parent.firstChild);
		}
		if (node) {
			parent.appendChild(node);
		}
	});
	if (removedNodes.length > 0 || addedNodes.length > 0) {
		queueMutationRecord({ type: 'childList', target: parent, addedNodes, removedNodes });
	}
}
