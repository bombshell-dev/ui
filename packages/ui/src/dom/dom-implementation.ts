/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import {
	createHTMLDocument,
	type Document,
	DocumentType,
	type HTMLDocument,
	XMLDocument,
} from '../dom.ts';
import { HTML_NS, SVG_NS, toNamespace } from './namespaces.ts';
import { validateDocumentTypeName } from './validation.ts';

/** The content type `createDocument` gives a document, by the namespace of its element. */
const XML_CONTENT_TYPES: Record<string, string> = {
	[HTML_NS]: 'application/xhtml+xml',
	[SVG_NS]: 'image/svg+xml',
};

export class DOMImplementation {
	#document: Document;
	constructor(document: Document) {
		this.#document = document;
	}

	// oxlint-disable-next-line bombshell-dev/max-params -- DOMImplementation.createDocument uses three positional arguments.
	createDocument(
		namespace: string | null,
		qualifiedName: string | null,
		doctype: DocumentType | null = null,
	): XMLDocument {
		if (arguments.length < 2) {
			throw new TypeError('createDocument requires a namespace and qualified name');
		}
		const namespaceURI = toNamespace(namespace);
		const name = qualifiedName === null ? '' : `${qualifiedName}`;
		if (doctype !== null && !(doctype instanceof DocumentType)) {
			throw new TypeError('createDocument requires a DocumentType or null for its doctype');
		}

		const document = new XMLDocument(
			(nodes) => this.#document.notify(nodes),
			XML_CONTENT_TYPES[namespaceURI ?? ''] ?? 'application/xml',
		);
		const element = name === '' ? null : document.createElementNS(namespaceURI, name);
		if (doctype !== null) {
			document.appendChild(doctype);
		}
		if (element !== null) {
			document.appendChild(element);
		}
		return document;
	}

	createHTMLDocument(title?: string): HTMLDocument {
		return createHTMLDocument((nodes) => this.#document.notify(nodes), title);
	}

	// oxlint-disable-next-line bombshell-dev/max-params -- DOMImplementation.createDocumentType requires three positional arguments.
	createDocumentType(name: string, publicId: string, systemId: string): DocumentType {
		if (arguments.length < 3) {
			throw new TypeError('createDocumentType requires a name, public ID, and system ID');
		}
		const options = {
			owner: this.#document,
			name: `${name}`,
			publicId: `${publicId}`,
			systemId: `${systemId}`,
		};
		validateDocumentTypeName(options.name);
		return new DocumentType(options);
	}
}
