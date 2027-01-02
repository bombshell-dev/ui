/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { asciiLowercase, stripAndCollapseAsciiWhitespace } from './ascii.ts';
import { findElement, findElements } from './traverse.ts';
import {
	Attr,
	attributesOf,
	CDATASection,
	Comment,
	createElementUnchecked,
	DocumentFragment,
	DocumentType,
	DOMImplementation,
	Element,
	HTMLDocument,
	Node,
	ParentNode,
	ProcessingInstruction,
	Text,
	XMLDocument,
} from '../dom.ts';
import { isParserDocument } from '../parsing/parser-document.ts';
import { domSteps } from './steps.ts';
import { ownedBy } from './node-owner.ts';
import { childTextContent, setTextContent } from './text-content.ts';
import {
	defineEventHandlers,
	globalEventHandlers,
	type GlobalEventHandlers,
} from '../events/event-handlers.ts';
import { createEvent, eventParent } from '../events/event-target.ts';
import { adoptStyleSheets, CSSStyleSheet } from '../css/style-sheet.ts';
import { getActiveElement } from '../focus/active-element.ts';
import { HTMLCollection } from './html-collection.ts';
import { mixin } from './mixins/mixin.ts';
import { HTML_NS, SVG_NS, toNamespace, toQualifiedName } from './namespaces.ts';
import { Selection } from '../window/selection.ts';
import { NodeFilter, type NodeFilterInput, TreeWalker } from './traversal.ts';
import {
	validateAttributeName,
	validateAttributeNamespace,
	validateElementName,
	validateElementNamespace,
} from './validation.ts';
import type { Window } from '../window/window.ts';

interface ElementName {
	namespaceURI: string;
	localName: string;
}

const HTML_HTML: ElementName = { namespaceURI: HTML_NS, localName: 'html' };
const HTML_HEAD: ElementName = { namespaceURI: HTML_NS, localName: 'head' };
const HTML_TITLE: ElementName = { namespaceURI: HTML_NS, localName: 'title' };
const SVG_SVG: ElementName = { namespaceURI: SVG_NS, localName: 'svg' };
const SVG_TITLE: ElementName = { namespaceURI: SVG_NS, localName: 'title' };

/** The DOM keeps `ownerDocument` readonly to script; adoption is the one place that changes it. */
type NodeDocument = { ownerDocument: Document | null };

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class Document extends mixin(Node, [ParentNode]) {
	declare readonly ownerDocument: null;

	readonly implementation: DOMImplementation;
	readonly #forms = new HTMLCollection(() =>
		findElements(
			this.childNodes,
			(element) => element.namespaceURI === HTML_NS && element.localName === 'form',
		),
	);

	/** A load event stops at the document. https://dom.spec.whatwg.org/#interface-document */
	override [eventParent](event: Event): Window | null {
		return event.type === 'load' ? null : this.defaultView;
	}

	get defaultView(): Window | null {
		return null;
	}

	/** https://dom.spec.whatwg.org/#dom-document-createtreewalker */
	createTreeWalker(
		root: Node,
		whatToShow: number = NodeFilter.SHOW_ALL,
		filter: NodeFilterInput = null,
	): TreeWalker {
		if (!(root instanceof Node)) {
			throw new TypeError('createTreeWalker requires a node');
		}
		return new TreeWalker(root, whatToShow, filter ?? null);
	}

	/** @clack/ui documents have no browsing context, so they have no location. */
	get location(): null {
		return null;
	}

	get contentType(): string {
		return this.#contentType;
	}

	#selection?: Selection;

	getSelection(): Selection | null {
		return (this.#selection ??= new Selection());
	}

	readonly #contentType: string;
	readonly #notify: (nodes: Iterable<Node>) => void;

	constructor(notify: Node['notify'] = () => {}, contentType = 'application/xml') {
		super(null);
		this.#notify = notify;
		this.#contentType = contentType;
		this.implementation = new DOMImplementation(this);
	}

	override notify(nodes: Iterable<Node>): void {
		this.#notify(nodes);
	}

	/** The sheets themselves, behind the one proxy every caller sees, so a kept reference stays live. */
	readonly #adoptedSheets: CSSStyleSheet[] = [];
	readonly #adoptedStyleSheets: CSSStyleSheet[] = this.#observeStyleSheets(this.#adoptedSheets);

	/**
	 * The constructed sheets in the document's cascade, after its built-in sheet. Like the DOM's observable
	 * array, it can be assigned or changed in place.
	 */
	get adoptedStyleSheets(): CSSStyleSheet[] {
		return this.#adoptedStyleSheets;
	}

	set adoptedStyleSheets(sheets: Iterable<CSSStyleSheet>) {
		const next = [...sheets];
		checkStyleSheets(next);
		// Swap the contents rather than the array, as browsers do, so a reference taken earlier still writes here.
		this.#adoptedSheets.splice(0, this.#adoptedSheets.length, ...next);
		adoptStyleSheets(this, this.#adoptedSheets);
	}

	/** An array that writes each change through to the cascade, as an observable array does. */
	#observeStyleSheets(sheets: CSSStyleSheet[]): CSSStyleSheet[] {
		const sync = (): void => adoptStyleSheets(this, sheets);
		return new Proxy(sheets, {
			set(target, property, value: unknown) {
				if (typeof property === 'string' && /^\d+$/.test(property)) {
					checkStyleSheets([value]);
				}
				const done = Reflect.set(target, property, value);
				sync();
				return done;
			},
			deleteProperty(target, property) {
				const done = Reflect.deleteProperty(target, property);
				sync();
				return done;
			},
		});
	}

	get nodeType(): number {
		return Node.DOCUMENT_NODE;
	}

	get nodeName(): string {
		return '#document';
	}

	get activeElement(): Element | null {
		return (
			getActiveElement(this) ??
			(this instanceof HTMLDocument ? this.body : null) ??
			this.documentElement
		);
	}

	get doctype(): DocumentType | null {
		return this.childNodes.find((child) => child instanceof DocumentType) ?? null;
	}

	get documentElement(): Element | null {
		return this.childNodes.find((child) => child instanceof Element) ?? null;
	}

	get forms(): HTMLCollection {
		return this.#forms;
	}

	get title(): string {
		const root = this.documentElement;
		const element = isElement(root, SVG_SVG)
			? childElement(root, SVG_TITLE)
			: findElement(this.childNodes, (node) => isElement(node, HTML_TITLE));
		return stripAndCollapseAsciiWhitespace(element ? childTextContent(element) : '');
	}

	set title(value: string) {
		const root = this.documentElement;
		let element: Element | null;
		if (isElement(root, SVG_SVG)) {
			element = childElement(root, SVG_TITLE);
			if (!element) {
				element = root.insertBefore(
					this.createElementNS(SVG_NS, SVG_TITLE.localName),
					root.firstChild,
				) as Element;
			}
		} else if (root?.namespaceURI === HTML_NS) {
			element = findElement(this.childNodes, (node) => isElement(node, HTML_TITLE));
			if (!element) {
				const head = isElement(root, HTML_HTML) ? childElement(root, HTML_HEAD) : null;
				if (!head) {
					return;
				}
				element = head.appendChild(this.createElementNS(HTML_NS, HTML_TITLE.localName)) as Element;
			}
		} else {
			return;
		}
		setTextContent(element, `${value}`);
	}

	getElementsByTagName(qualifiedName: string): HTMLCollection {
		if (arguments.length === 0) {
			throw new TypeError('getElementsByTagName requires a qualified name');
		}
		const name = `${qualifiedName}`;
		const lowerName = asciiLowercase(name);
		return new HTMLCollection(() =>
			findElements(this.childNodes, (element) => {
				return (
					name === '*' ||
					toQualifiedName(element.prefix, element.localName) ===
						(this instanceof HTMLDocument && element.namespaceURI === HTML_NS ? lowerName : name)
				);
			}),
		);
	}

	getElementById(id: string): Element | null {
		if (arguments.length === 0) {
			throw new TypeError('getElementById requires an ID');
		}
		const name = `${id}`;
		if (name === '') {
			return null;
		}
		return findElement(this.childNodes, (element) => element.id === name);
	}

	createElement(tagName: string): Element {
		if (arguments.length === 0) {
			throw new TypeError('createElement requires a tag name');
		}
		const localName = `${tagName}`;
		validateElementName(localName);
		return createElementUnchecked(this, {
			localName: asciiLowercase(localName),
			namespaceURI: HTML_NS,
			prefix: null,
		});
	}

	createEvent(eventInterface: string): Event {
		if (arguments.length === 0) {
			throw new TypeError('createEvent requires an event interface');
		}
		return createEvent(eventInterface);
	}

	createElementNS(namespace: string | null, qualifiedName: string): Element {
		if (arguments.length < 2) {
			throw new TypeError('createElementNS requires a namespace and qualified name');
		}
		const namespaceURI = toNamespace(namespace);
		const name = `${qualifiedName}`;
		const { prefix, localName } = validateElementNamespace(namespaceURI, name);
		return createElementUnchecked(this, { localName, namespaceURI, prefix });
	}

	createAttribute(localName: string): Attr {
		const name = `${localName}`;
		validateAttributeName(name);
		return new Attr(this, asciiLowercase(name));
	}

	createAttributeNS(namespace: string | null, qualifiedName: string): Attr {
		if (arguments.length < 2) {
			throw new TypeError('createAttributeNS requires a namespace and qualified name');
		}
		const namespaceURI = toNamespace(namespace);
		const name = `${qualifiedName}`;
		const { prefix, localName } = validateAttributeNamespace(namespaceURI, name);
		return new Attr(this, localName, { namespaceURI, prefix });
	}

	createTextNode(data: string): Text {
		return ownedBy(this, () => new Text(String(data)));
	}

	createCDATASection(data: string): CDATASection {
		if (arguments.length === 0) {
			throw new TypeError('createCDATASection requires data');
		}
		const content = `${data}`;
		if (this instanceof HTMLDocument) {
			throw new DOMException('HTML documents cannot create CDATA sections', 'NotSupportedError');
		}
		if (content.includes(']]>')) {
			throw new DOMException('CDATA sections cannot contain ]]>', 'InvalidCharacterError');
		}
		return ownedBy(this, () => new CDATASection(content));
	}

	createDocumentFragment(): DocumentFragment {
		return ownedBy(this, () => new DocumentFragment());
	}

	/** A cloned document is the document of its own descendants, and forwards its notifications to this one. */
	override cloneNode(subtree = false): Document {
		const notify = (nodes: Iterable<Node>): void => this.notify(nodes);
		const copy =
			this instanceof HTMLDocument
				? new HTMLDocument(notify)
				: new XMLDocument(notify, this.contentType);
		if (subtree) {
			for (const child of this.childNodes) {
				copy.appendChild(copy.importNode(child, true));
			}
		}
		return copy;
	}

	/**
	 * [Clones](https://dom.spec.whatwg.org/#concept-node-clone) `node` into this document: its name, data, and
	 * attributes, and its descendants when `subtree` is set.
	 */
	importNode(node: Node, subtree = false): Node {
		if (!(node instanceof Node)) {
			throw new TypeError('importNode requires a Node');
		}
		const copy = this.#copy(node);
		const options = { copy, subtree };
		for (const cloned of domSteps.cloned) {
			cloned(node, options);
		}
		if (subtree) {
			for (const child of node.childNodes) {
				copy.appendChild(this.importNode(child, true));
			}
		}
		return copy;
	}

	#copy(node: Node): Node {
		if (node instanceof Element) {
			const copy = createElementUnchecked(this, node);
			for (const attribute of attributesOf(node)) {
				copy.setAttributeNodeNS(this.#copy(attribute) as Attr);
			}
			return copy;
		}
		if (node instanceof Attr) {
			const { localName, namespaceURI, prefix, value } = node;
			return new Attr(this, localName, { namespaceURI, prefix, value });
		}
		if (node instanceof CDATASection) {
			return ownedBy(this, () => new CDATASection(node.data));
		}
		if (node instanceof Text) {
			return ownedBy(this, () => new Text(node.data));
		}
		if (node instanceof Comment) {
			return ownedBy(this, () => new Comment(node.data));
		}
		if (node instanceof ProcessingInstruction) {
			return new ProcessingInstruction(this, node.target, node.data);
		}
		if (node instanceof DocumentType) {
			const { name, publicId, systemId } = node;
			return new DocumentType({ owner: this, name, publicId, systemId });
		}
		if (node instanceof DocumentFragment) {
			return ownedBy(this, () => new DocumentFragment());
		}
		throw new DOMException(`Cannot import a ${node.nodeName} node`, 'NotSupportedError');
	}

	/**
	 * [Adopts](https://dom.spec.whatwg.org/#concept-node-adopt) `node`: removes it from its parent, then moves it, its
	 * descendants, and their attributes to this document. Moved nodes are marked changed, since layout may hold output
	 * for them from an earlier frame and any edits made since were reported to the old document. Nodes from a parser
	 * document were never laid out, so they skip the marks.
	 */
	adoptNode<T extends Node>(node: T): T {
		if (!(node instanceof Node)) {
			throw new TypeError('adoptNode requires a Node');
		}
		if (node instanceof Document) {
			throw new DOMException('Documents cannot be adopted', 'NotSupportedError');
		}
		node.parentNode?.removeChild(node);
		const previous = node.ownerDocument!;
		if (previous === this) {
			return node;
		}
		const moved: Node[] = [node];
		for (let index = 0; index < moved.length; index++) {
			const current = moved[index]!;
			(current as NodeDocument).ownerDocument = this;
			if (current instanceof Element) {
				for (const attribute of attributesOf(current)) {
					(attribute as NodeDocument).ownerDocument = this;
				}
			}
			for (const adopted of domSteps.adopted) {
				adopted(current, this);
			}
			for (const child of current.childNodes) {
				moved.push(child);
			}
		}
		if (!isParserDocument(previous)) {
			this.notify(moved);
		}
		return node;
	}

	createComment(data: string): Text {
		return ownedBy(this, () => new Comment(String(data)));
	}

	createProcessingInstruction(target: string, data: string): ProcessingInstruction {
		return new ProcessingInstruction(this, target, data);
	}
}

export interface Document extends GlobalEventHandlers {}

defineEventHandlers(Document.prototype, globalEventHandlers);

function isElement(node: Node | null, name: ElementName): node is Element & ElementName {
	return (
		node instanceof Element &&
		node.namespaceURI === name.namespaceURI &&
		node.localName === name.localName
	);
}

function childElement(parent: Element, name: ElementName): Element | null {
	return parent.childNodes.find((child) => isElement(child, name)) ?? null;
}

function checkStyleSheets(sheets: readonly unknown[]): asserts sheets is CSSStyleSheet[] {
	for (const sheet of sheets) {
		if (!(sheet instanceof CSSStyleSheet)) {
			throw new TypeError('adoptedStyleSheets only holds CSSStyleSheet objects');
		}
	}
}
