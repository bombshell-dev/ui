/* oxlint-disable bombshell-dev/exported-function-async -- DOM serialization is synchronous. */

import { html, serialize as serializeHTML, serializeOuter as serializeOuterHTML } from 'parse5';
import type { TreeAdapter, TreeAdapterTypeMap } from 'parse5';
import { Comment, type Document, DocumentType, Element, Node, Text, XMLDocument } from './dom.ts';

/** Serialize an element's children as HTML. */
export function serialize(element: Element): string {
	assertHTMLDocument(element);
	return serializeHTML(element, { treeAdapter });
}

/** Serialize an element and its children as HTML. */
export function serializeOuter(element: Element): string {
	assertHTMLDocument(element);
	return serializeOuterHTML(element, { treeAdapter });
}

function assertHTMLDocument(element: Element): void {
	if (element.ownerDocument instanceof XMLDocument) {
		throw new DOMException('XML serialization is not supported', 'NotSupportedError');
	}
}

function unsupported(): never {
	throw new DOMException('This tree adapter only supports serialization', 'NotSupportedError');
}

type DOMTree = TreeAdapterTypeMap<
	Node,
	Node,
	Node,
	Document,
	Node,
	Element,
	Comment,
	Text,
	Element,
	DocumentType
>;

const treeAdapter: TreeAdapter<DOMTree> = {
	getAttrList(element) {
		return Array.from(element.attributes, (attribute) => ({
			name: attribute.localName,
			value: attribute.value,
			namespace: attribute.namespaceURI ?? undefined,
			prefix: attribute.prefix ?? undefined,
		}));
	},
	getChildNodes(node) {
		if (node.childNodes.some((child) => child.nodeType === Node.PROCESSING_INSTRUCTION_NODE)) {
			throw new DOMException(
				'Processing instruction serialization is not supported',
				'NotSupportedError',
			);
		}
		return Array.from(node.childNodes);
	},
	getCommentNodeContent: (node) => node.data,
	getDocumentMode: unsupported,
	getDocumentTypeNodeName: (node) => node.name,
	getDocumentTypeNodePublicId: (node) => node.publicId,
	getDocumentTypeNodeSystemId: (node) => node.systemId,
	getFirstChild: (node) => node.firstChild,
	getNamespaceURI: (element) => element.namespaceURI as html.NS,
	getNodeSourceCodeLocation: () => undefined,
	getParentNode: (node) => node.parentNode,
	getTagName(element) {
		if (
			element.namespaceURI === html.NS.HTML ||
			element.namespaceURI === html.NS.SVG ||
			element.namespaceURI === html.NS.MATHML
		) {
			return element.localName;
		}
		return element.prefix === null ? element.localName : `${element.prefix}:${element.localName}`;
	},
	getTextNodeContent: (node) => node.data,
	getTemplateContent() {
		throw new DOMException('Template contents are not supported', 'NotSupportedError');
	},
	isCommentNode: (node): node is Comment => node instanceof Comment,
	isDocumentTypeNode: (node): node is DocumentType => node instanceof DocumentType,
	isElementNode: (node): node is Element => node instanceof Element,
	isTextNode: (node): node is Text => node instanceof Text,
	adoptAttributes: unsupported,
	appendChild: unsupported,
	createCommentNode: unsupported,
	createTextNode: unsupported,
	createDocument: unsupported,
	createDocumentFragment: unsupported,
	createElement: unsupported,
	detachNode: unsupported,
	insertBefore: unsupported,
	insertText: unsupported,
	insertTextBefore: unsupported,
	setDocumentMode: unsupported,
	setDocumentType: unsupported,
	setNodeSourceCodeLocation: unsupported,
	updateNodeSourceCodeLocation: unsupported,
	setTemplateContent: unsupported,
};
