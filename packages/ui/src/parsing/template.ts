import {
	type Document,
	type DocumentFragment,
	HTMLDocument,
	HTMLElement,
	XMLDocument,
} from '../dom.ts';
import { isParserDocument } from './parser-document.ts';
import { registerSteps } from '../dom/steps.ts';

/** Each document's template contents owner. A contents owner is its own, so nested templates share it. */
const templateContentsOwners = new WeakMap<Document, Document>();

/**
 * The [document](https://html.spec.whatwg.org/multipage/scripting.html#appropriate-template-contents-owner-document)
 * that holds the contents of `document`'s templates. Nobody renders it, so edits to template contents notify nobody.
 */
function templateContentsOwner(document: Document): Document {
	// Parsed templates keep their contents in the parser document too, so the parse adopts nothing.
	if (isParserDocument(document)) {
		return document;
	}
	let owner = templateContentsOwners.get(document);
	if (!owner) {
		owner =
			document instanceof HTMLDocument ? new HTMLDocument(() => {}) : new XMLDocument(() => {});
		templateContentsOwners.set(document, owner);
		templateContentsOwners.set(owner, owner);
	}
	return owner;
}

export class HTMLTemplateElement extends HTMLElement {
	readonly #content = templateContentsOwner(this.ownerDocument).createDocumentFragment();

	/** The template's contents, which belong to a document nobody renders. They are not its children. */
	get content(): DocumentFragment {
		return this.#content;
	}
}

registerSteps({
	cloned(node, { copy, subtree }) {
		if (!subtree || !(node instanceof HTMLTemplateElement)) {
			return;
		}
		const { content } = copy as HTMLTemplateElement;
		for (const child of node.content.childNodes) {
			content.appendChild(content.ownerDocument.importNode(child, true));
		}
	},
	adopted(node, document) {
		if (node instanceof HTMLTemplateElement) {
			templateContentsOwner(document).adoptNode(node.content);
		}
	},
});
