/* oxlint-disable bombshell-dev/exported-function-async -- DOM serialization is synchronous. */

import {
	serialize as serializeHTML,
	serializeOuter as serializeOuterHTML,
	type NodeType,
	type TreeSource,
} from '@bomb.sh/html/sink';
import { Element, type Node, XMLDocument } from './dom.ts';

/** Serialize an element's children as HTML. */
export function serialize(element: Element): string {
	assertHTMLDocument(element);
	return serializeHTML(element as Node, { source });
}

/** Serialize an element and its children as HTML. */
export function serializeOuter(element: Element): string {
	assertHTMLDocument(element);
	return serializeOuterHTML(element as Node, { source });
}

function assertHTMLDocument(element: Element): void {
	if (element.ownerDocument instanceof XMLDocument) {
		throw new DOMException('XML serialization is not supported', 'NotSupportedError');
	}
}

// Serialization only reads elements through namespace, attributes and prefix.
// There is no `content` reader because templates have no `content` fragment yet (#167), so a
// template serializes its children instead of its contents.
const source: TreeSource<Node> = {
	type: (node) => node.nodeType as NodeType,
	children: (node) => node.childNodes,
	// A doctype's nodeName is its name, and a processing instruction's is its target.
	name: (node) => (node instanceof Element ? node.localName : node.nodeName),
	namespace: (element) => (element as Element).namespaceURI,
	attributes: (element) =>
		Array.from((element as Element).attributes, (attribute) => ({
			namespace: attribute.namespaceURI,
			prefix: attribute.prefix,
			localName: attribute.localName,
			value: attribute.value,
		})),
	data: (node) => node.nodeValue ?? '',
	prefix: (element) => (element as Element).prefix,
};
