/* oxlint-disable bombshell-dev/exported-function-async -- DOM parsing is synchronous. */

import {
	Namespace,
	parse as parseHTML,
	parseFragment as parseHTMLFragment,
	type Attribute,
	type FragmentContext,
	type TreeSink,
} from '@bomb.sh/html/sink';
import { asciiLowercase } from './ascii.ts';
import {
	Attr,
	createElementUnchecked,
	createParserDocument,
	type Document,
	type DocumentFragment,
	DocumentType,
	Element,
	getDocumentMode,
	HTMLDocument,
	type HTMLTemplateElement,
	type Node,
	setDocumentMode,
	type Text,
	XMLDocument,
} from './dom.ts';

/** Parse `html` as a document, as `DOMParser` does for `text/html`. */
export function parseDocument(html: string): HTMLDocument {
	// Nothing renders the new document, so it notifies nobody.
	return parseHTML(html, { sink: createSink(new HTMLDocument()) }) as HTMLDocument;
}

/** Parse `html` as the children of `context`, following the HTML fragment parsing algorithm. */
export function parseFragment(context: Element, html: string): DocumentFragment {
	const document = context.ownerDocument;
	if (document instanceof XMLDocument) {
		throw new DOMException('XML fragment parsing is not supported', 'NotSupportedError');
	}
	// Build in a document nobody renders, so the parse sends no change notifications. Inserting the result adopts
	// it into the context's document.
	const options = { context: fragmentContext(context), sink: createSink(createParserDocument()) };
	return parseHTMLFragment(html, options) as DocumentFragment;
}

function fragmentContext(element: Element): FragmentContext {
	const namespace = element.namespaceURI;
	if (
		namespace !== Namespace.HTML &&
		namespace !== Namespace.SVG &&
		namespace !== Namespace.MathML
	) {
		throw new DOMException(
			`Parsing HTML inside a ${namespace ?? 'null'} namespace element is not supported`,
			'NotSupportedError',
		);
	}
	return {
		name: element.localName,
		namespace,
		inForm: isInForm(element),
		htmlIntegrationPoint: isHTMLIntegrationPoint(element),
		quirksMode: getDocumentMode(element.ownerDocument),
	};
}

function isInForm(element: Element): boolean {
	for (let current: Node | null = element; current; current = current.parentNode) {
		if (
			current instanceof Element &&
			current.namespaceURI === Namespace.HTML &&
			current.localName === 'form'
		) {
			return true;
		}
	}
	return false;
}

function isHTMLIntegrationPoint(element: Element): boolean {
	if (element.namespaceURI !== Namespace.MathML || element.localName !== 'annotation-xml') {
		return false;
	}
	const encoding = asciiLowercase(element.getAttribute('encoding') ?? '');
	return encoding === 'text/html' || encoding === 'application/xhtml+xml';
}

function createSink(document: Document): TreeSink<Node> {
	const setAttributes = (element: Element, attributes: readonly Attribute[]): void => {
		for (const { localName, namespace, prefix, value } of attributes) {
			element.setAttributeNodeNS(
				new Attr(document, localName, { namespaceURI: namespace, prefix, value }),
			);
		}
	};
	return {
		createRoot: (fragment) => (fragment ? document.createDocumentFragment() : document),
		createElement(localName, namespace, attributes) {
			const element = createElementUnchecked(document, {
				localName,
				namespaceURI: namespace,
				prefix: null,
			});
			setAttributes(element, attributes);
			return element;
		},
		createText: (data) => document.createTextNode(data),
		createComment: (data) => document.createComment(data),
		createDoctype: (name, publicId, systemId) =>
			new DocumentType({ owner: document, name, publicId, systemId }),
		// HTML parsing never creates processing instructions.
		createProcessingInstruction: () => unsupported('Processing instructions'),
		templateContents: (template) => (template as HTMLTemplateElement).content,
		insert: (parent, child, ref) => {
			parent.insertBefore(child, ref);
		},
		remove: (child) => child.remove(),
		moveChildren(from, to) {
			while (from.firstChild) {
				to.appendChild(from.firstChild);
			}
		},
		appendText(text, data) {
			(text as Text).data += data;
		},
		addAttributes: (element, attributes) => setAttributes(element as Element, attributes),
		setQuirksMode: (mode) => setDocumentMode(document, mode),
	};
}

function unsupported(what: string): never {
	throw new DOMException(`${what} are not supported`, 'NotSupportedError');
}
