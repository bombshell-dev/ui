import { type DocumentFragment, type Element, Text } from '../dom.ts';
import { replaceAll } from './insertion.ts';
import { inclusiveDescendants } from './traverse.ts';

export function getTextContent(node: Element | DocumentFragment): string {
	const parts: string[] = [];
	for (const descendant of inclusiveDescendants(node)) {
		if (descendant instanceof Text) {
			parts.push(descendant.data);
		}
	}
	return parts.join('');
}

/** https://dom.spec.whatwg.org/#concept-child-text-content */
export function childTextContent(node: Element): string {
	return node.childNodes
		.filter((child) => child instanceof Text)
		.map((text) => text.data)
		.join('');
}

export function setTextContent(node: Element | DocumentFragment, content: string): void {
	replaceAll(node, content === '' ? null : node.ownerDocument.createTextNode(content));
}
