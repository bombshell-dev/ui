import type { Element, Node } from '../dom.ts';
import { HTML_NS } from '../dom/namespaces.ts';

/**
 * The children of `element` that are rendered: a closed `<details>` shows only its first `<summary>`,
 * whatever display its other content asks for, as browsers keep that content out of the slot they render.
 * https://html.spec.whatwg.org/multipage/rendering.html#the-details-and-summary-elements
 */
export function renderedChildNodes(element: Element): IterableIterator<Node, undefined> {
	if (!isClosedDetails(element)) {
		return element.childNodes.values();
	}
	const summary = mainSummaryOf(element);
	return (summary ? [summary as Node] : []).values();
}

/** Whether `node` is inside a closed `<details>` without being its first `<summary>` or inside that. */
export function isInClosedDetails(node: Node): boolean {
	for (
		let child: Node = node, parent = node.parentNode;
		parent;
		child = parent, parent = parent.parentNode
	) {
		if (isClosedDetails(parent) && child !== mainSummaryOf(parent as Element)) {
			return true;
		}
	}
	return false;
}

function isClosedDetails(node: Node): boolean {
	const element = node as Element;
	return (
		element.namespaceURI === HTML_NS &&
		element.localName === 'details' &&
		!element.hasAttributeNS(null, 'open')
	);
}

function mainSummaryOf(details: Element): Element | undefined {
	return [...details.children].find(
		(child) => child.namespaceURI === HTML_NS && child.localName === 'summary',
	);
}
