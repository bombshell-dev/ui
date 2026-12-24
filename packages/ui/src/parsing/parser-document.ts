import { type Document, HTMLDocument } from '../dom.ts';

/** Documents only the fragment parser builds in. Their nodes have never been laid out. */
const parserDocuments = new WeakSet<Document>();

export function isParserDocument(document: Document): boolean {
	return parserDocuments.has(document);
}

/**
 * @internal
 * Creates a document for the fragment parser to build in. It notifies nobody, and nodes adopted out of it need no
 * change marks.
 */
export function createParserDocument(): HTMLDocument {
	const document = new HTMLDocument(() => {});
	parserDocuments.add(document);
	return document;
}
