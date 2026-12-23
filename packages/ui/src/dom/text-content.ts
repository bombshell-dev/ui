import { type DocumentFragment, type Element, Text } from '../dom.ts';
import { replaceAll } from './insertion.ts';

export function getTextContent(node: Element | DocumentFragment): string {
	const parts: string[] = [];
	const stack = node.childNodes.toReversed();
	while (stack.length > 0) {
		const descendant = stack.pop()!;
		if (descendant instanceof Text) {
			parts.push(descendant.data);
		}
		for (const child of descendant.childNodes.toReversed()) {
			stack.push(child);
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
