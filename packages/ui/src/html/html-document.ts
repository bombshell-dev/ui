import { Document, HTMLBodyElement, HTMLHeadElement, HTMLHtmlElement, type Node } from '../dom.ts';

export function createHTMLDocument(notify: Node['notify'], title?: string): HTMLDocument {
	const titleText = title === undefined ? undefined : `${title}`;
	const document = new HTMLDocument(notify);
	const doctype = document.implementation.createDocumentType('html', '', '');
	document.appendChild(doctype);

	const root = document.createElement('html');
	const head = document.createElement('head');
	const body = document.createElement('body');

	root.appendChild(head);
	if (titleText !== undefined) {
		const titleElement = document.createElement('title');
		head.appendChild(titleElement);
		titleElement.appendChild(document.createTextNode(titleText));
	}
	root.appendChild(body);
	document.appendChild(root);

	return document;
}

export class HTMLDocument extends Document {
	constructor(notify?: Node['notify']) {
		super(notify, 'text/html');
	}

	get head(): HTMLHeadElement | null {
		const root = this.documentElement;
		return root instanceof HTMLHtmlElement
			? (root.childNodes.find((child) => child instanceof HTMLHeadElement) ?? null)
			: null;
	}

	get body(): HTMLBodyElement | null {
		const root = this.documentElement;
		return root instanceof HTMLHtmlElement
			? (root.childNodes.find((child) => child instanceof HTMLBodyElement) ?? null)
			: null;
	}
}
