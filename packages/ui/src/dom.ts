/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */

import {
	compile,
	findElement,
	findElements,
	querySelector,
	querySelectorAll,
} from './css-select.ts';
import { asciiUppercase, asciiLowercase } from './ascii.ts';
import { exposeAttributes, NamedNodeMap } from './named-node-map.ts';
import { HTMLCollection } from './html-collection.ts';
import { StyleDeclaration } from './style.ts';
import {
	defineEventHandlers,
	globalEventHandlers,
	type GlobalEventHandlers,
} from './event-handlers.ts';
import type { Window } from './window.ts';
import { getSelection, type Selection } from './selection.ts';
import { serialize, serializeOuter } from './serialize.ts';
import { parseFragment } from './parse.ts';
import { queueMutationRecord, withoutMutationRecords } from './mutation-observer.ts';
import { createMixin, mixin, type Constructor } from './mixin.ts';
import { parseTabIndex } from './parse-tab-index.ts';
import {
	addEventListener,
	removeEventListener,
	createEvent,
	dispatch,
	type ListenerCallback,
	type ListenerOptions,
} from './events.ts';
import {
	validateElementName,
	validateElementNamespace,
	validateAttributeName,
	validateAttributeNamespace,
	validateDocumentTypeName,
} from './validation.ts';
import { DOMStringMap } from './dom-string-map.ts';
import { DOMTokenList } from './dom-token-list.ts';
import { traverse } from './traverse.ts';
import { NodeFilter, TreeWalker, type NodeFilterInput } from './traversal.ts';
import { getBuiltInInternals } from './element-internals.ts';
import { getUserAgentStates, hasUserAgentState } from './element-state.ts';

export { NodeFilter, TreeWalker, type NodeFilterInput } from './traversal.ts';

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const SVG_NS = 'http://www.w3.org/2000/svg';

export { DOMTokenList } from './dom-token-list.ts';

interface ElementName {
	namespaceURI: string;
	localName: string;
}

export { MutationObserver, MutationRecord } from './mutation-observer.ts';

const HTML_HTML: ElementName = { namespaceURI: HTML_NS, localName: 'html' };
const HTML_HEAD: ElementName = { namespaceURI: HTML_NS, localName: 'head' };
const HTML_TITLE: ElementName = { namespaceURI: HTML_NS, localName: 'title' };
const SVG_SVG: ElementName = { namespaceURI: SVG_NS, localName: 'svg' };
const SVG_TITLE: ElementName = { namespaceURI: SVG_NS, localName: 'title' };

const NODE_TYPE_NAMES = [
	'ELEMENT_NODE',
	'ATTRIBUTE_NODE',
	'TEXT_NODE',
	'CDATA_SECTION_NODE',
	'PROCESSING_INSTRUCTION_NODE',
	'COMMENT_NODE',
	'DOCUMENT_NODE',
	'DOCUMENT_TYPE_NODE',
	'DOCUMENT_FRAGMENT_NODE',
] as const;

const DOCUMENT_POSITION_NAMES = [
	'DOCUMENT_POSITION_DISCONNECTED',
	'DOCUMENT_POSITION_PRECEDING',
	'DOCUMENT_POSITION_FOLLOWING',
	'DOCUMENT_POSITION_CONTAINS',
	'DOCUMENT_POSITION_CONTAINED_BY',
	'DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC',
] as const;

/** Arbitrary but stable order between disconnected trees, keyed by root. */
const treeOrder = new WeakMap<Node, number>();
let nextTreeOrder = 0;

function treeOrderOf(root: Node): number {
	let order = treeOrder.get(root);
	if (order === undefined) {
		order = nextTreeOrder++;
		treeOrder.set(root, order);
	}
	return order;
}

/** Inclusive ancestors from the root down to `node`. */
function ancestry(node: Node): Node[] {
	const path: Node[] = [];
	for (let current: Node | null = node; current; current = current.parentNode) {
		path.push(current);
	}
	return path.toReversed();
}

export abstract class Node implements EventTarget {
	static readonly ELEMENT_NODE = 1;
	static readonly ATTRIBUTE_NODE = 2;
	static readonly TEXT_NODE = 3;
	static readonly CDATA_SECTION_NODE = 4;
	static readonly PROCESSING_INSTRUCTION_NODE = 7;
	static readonly COMMENT_NODE = 8;
	static readonly DOCUMENT_NODE = 9;
	static readonly DOCUMENT_TYPE_NODE = 10;
	static readonly DOCUMENT_FRAGMENT_NODE = 11;

	static readonly DOCUMENT_POSITION_DISCONNECTED = 0x01;
	static readonly DOCUMENT_POSITION_PRECEDING = 0x02;
	static readonly DOCUMENT_POSITION_FOLLOWING = 0x04;
	static readonly DOCUMENT_POSITION_CONTAINS = 0x08;
	static readonly DOCUMENT_POSITION_CONTAINED_BY = 0x10;
	static readonly DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC = 0x20;

	declare readonly ELEMENT_NODE: 1;
	declare readonly ATTRIBUTE_NODE: 2;
	declare readonly TEXT_NODE: 3;
	declare readonly CDATA_SECTION_NODE: 4;
	declare readonly PROCESSING_INSTRUCTION_NODE: 7;
	declare readonly COMMENT_NODE: 8;
	declare readonly DOCUMENT_NODE: 9;
	declare readonly DOCUMENT_TYPE_NODE: 10;
	declare readonly DOCUMENT_FRAGMENT_NODE: 11;

	declare readonly DOCUMENT_POSITION_DISCONNECTED: 0x01;
	declare readonly DOCUMENT_POSITION_PRECEDING: 0x02;
	declare readonly DOCUMENT_POSITION_FOLLOWING: 0x04;
	declare readonly DOCUMENT_POSITION_CONTAINS: 0x08;
	declare readonly DOCUMENT_POSITION_CONTAINED_BY: 0x10;
	declare readonly DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC: 0x20;

	readonly #childNodes: Node[] = [];
	readonly ownerDocument: Document | null;

	abstract readonly nodeType: number;
	abstract readonly nodeName: string;

	#parentNode: Node | null = null;

	constructor(owner: Document | null) {
		this.ownerDocument = owner;
	}

	static {
		// Web IDL constants live on the interface object and its prototype, not on each instance.
		for (const name of [...NODE_TYPE_NAMES, ...DOCUMENT_POSITION_NAMES]) {
			Object.defineProperty(Node.prototype, name, { value: Node[name], enumerable: true });
		}
	}

	protected notify(nodes: Iterable<Node>): void {
		this.ownerDocument?.notify(nodes);
	}

	addEventListener(
		this: EventTarget,
		type: string,
		listener: ListenerCallback | null,
		options: ListenerOptions | boolean = false,
	): void {
		if (arguments.length < 2) {
			throw new TypeError('addEventListener requires two arguments');
		}
		addEventListener(this, { type, listener, options });
	}

	removeEventListener(
		this: EventTarget,
		type: string,
		listener: ListenerCallback | null,
		options: EventListenerOptions | boolean = false,
	): void {
		if (arguments.length < 2) {
			throw new TypeError('removeEventListener requires two arguments');
		}
		removeEventListener(this, { type, listener, options });
	}

	dispatchEvent(this: EventTarget, event: Event): boolean {
		return dispatch(this, { event, isTrusted: false });
	}

	hasChildNodes(): boolean {
		return this.#childNodes.length > 0;
	}

	contains(node: Node | null): boolean {
		if (arguments.length === 0) {
			throw new TypeError('contains requires an argument');
		}
		if (node == null) {
			return false;
		}
		if (!(node instanceof Node)) {
			throw new TypeError('contains requires a Node or null');
		}
		for (let ancestor: Node | null = node; ancestor; ancestor = ancestor.parentNode) {
			if (ancestor === this) {
				return true;
			}
		}
		return false;
	}

	/** https://dom.spec.whatwg.org/#dom-node-comparedocumentposition */
	compareDocumentPosition(other: Node): number {
		if (arguments.length === 0) {
			throw new TypeError('compareDocumentPosition requires an argument');
		}
		if (!(other instanceof Node)) {
			throw new TypeError('compareDocumentPosition requires a Node');
		}
		if (other === this) {
			return 0;
		}

		let node1: Node | null = other;
		// oxlint-disable-next-line typescript/no-this-alias -- The spec rebinds node2 to an attribute's element.
		let node2: Node | null = this;
		let attr1: Attr | null = null;
		let attr2: Attr | null = null;

		if (node1 instanceof Attr) {
			attr1 = node1;
			node1 = attr1.ownerElement;
		}
		if (node2 instanceof Attr) {
			attr2 = node2;
			node2 = attr2.ownerElement;
			if (attr1 && node1 && node2 === node1) {
				const { attributes } = node1;
				for (let index = 0; index < attributes.length; index++) {
					const attr = attributes.item(index);
					if (attr === attr1) {
						return (
							Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC | Node.DOCUMENT_POSITION_PRECEDING
						);
					}
					if (attr === attr2) {
						return (
							Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC | Node.DOCUMENT_POSITION_FOLLOWING
						);
					}
				}
			}
		}

		const path1 = ancestry(node1 ?? other);
		const path2 = ancestry(node2 ?? this);
		if (!node1 || !node2 || path1[0] !== path2[0]) {
			const direction =
				treeOrderOf(path1[0]!) < treeOrderOf(path2[0]!)
					? Node.DOCUMENT_POSITION_PRECEDING
					: Node.DOCUMENT_POSITION_FOLLOWING;
			return (
				Node.DOCUMENT_POSITION_DISCONNECTED |
				Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC |
				direction
			);
		}

		if ((!attr1 && path2.includes(node1)) || (node1 === node2 && attr2)) {
			return Node.DOCUMENT_POSITION_CONTAINS | Node.DOCUMENT_POSITION_PRECEDING;
		}
		if ((!attr2 && path1.includes(node2)) || (node1 === node2 && attr1)) {
			return Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING;
		}

		// Both paths share a root and neither contains the other, so they diverge below a common parent.
		let depth = 0;
		while (path1[depth] === path2[depth]) {
			depth++;
		}
		const siblings = path1[depth - 1]!.childNodes;
		return siblings.indexOf(path1[depth]!) < siblings.indexOf(path2[depth]!)
			? Node.DOCUMENT_POSITION_PRECEDING
			: Node.DOCUMENT_POSITION_FOLLOWING;
	}

	get parentNode(): Node | null {
		return this.#parentNode;
	}

	get parentElement(): Element | null {
		return this.#parentNode instanceof Element ? this.#parentNode : null;
	}

	get childNodes(): ReadonlyArray<Node> {
		return this.#childNodes;
	}

	get firstChild(): Node | null {
		return this.#childNodes[0] ?? null;
	}

	get lastChild(): Node | null {
		return this.#childNodes[this.childNodes.length - 1] ?? null;
	}

	get previousSibling(): Node | null {
		if (!this.#parentNode) {
			return null;
		}
		const siblings = this.#parentNode.#childNodes;
		return siblings[siblings.indexOf(this) - 1] ?? null;
	}

	get nextSibling(): Node | null {
		if (!this.#parentNode) {
			return null;
		}
		const siblings = this.#parentNode.#childNodes;
		return siblings[siblings.indexOf(this) + 1] ?? null;
	}

	get nodeValue(): string | null {
		return null;
	}

	set nodeValue(_: string | null) {
		//ignore
	}

	get textContent(): string | null {
		return null;
	}

	set textContent(_: string | null) {
		//ignore
	}

	get isConnected(): boolean {
		// oxlint-disable-next-line typescript/no-this-alias -- This cursor walks the node's ancestry.
		for (let current: Node | null = this; current; current = current.parentNode) {
			if (current instanceof Document) {
				return true;
			}
		}
		return false;
	}

	getRootNode(): Node {
		// oxlint-disable-next-line typescript/no-this-alias -- This cursor walks the node's ancestry.
		for (let node: Node | null = this; node; node = node.parentNode) {
			if (!node.parentNode) {
				return node;
			}
		}
		return this;
	}

	appendChild(node: Node): Node {
		return this.insertBefore(node, null);
	}

	/** [Clones](https://dom.spec.whatwg.org/#concept-node-clone) this node into its own document. */
	cloneNode(subtree = false): Node {
		return this.ownerDocument!.importNode(this, subtree);
	}

	removeChild(node: Node): Node {
		const currentIndex = this.childNodes.indexOf(node);
		if (currentIndex < 0) {
			throw new DOMException(
				`cannot remove ${node.nodeName} from ${this.nodeName}. It is not a child`,
				'NotFoundError',
			);
		}

		const previousSibling = this.#childNodes[currentIndex - 1] ?? null;
		const nextSibling = this.#childNodes[currentIndex + 1] ?? null;
		this.#childNodes.splice(currentIndex, 1);
		node.#parentNode = null;
		queueMutationRecord({
			type: 'childList',
			target: this,
			removedNodes: [node],
			previousSibling,
			nextSibling,
		});

		// Removing the focused subtree clears focus without dispatching focus events.
		const document = this instanceof Document ? this : this.ownerDocument;
		const activeElement = document ? getActiveElement(document) : null;
		if (document && activeElement && node.contains(activeElement)) {
			setActiveElement(document, null);
		}
		// A removed subtree is no longer under the pointer.
		clearHover(node);
		optionsChanged(this, { child: node, inserted: false });

		this.notify([this]);
		return node;
	}

	remove(): void {
		this.parentNode?.removeChild(this);
	}

	/** https://dom.spec.whatwg.org/#concept-node-replace */
	replaceChild(node: Node, child: Node): Node {
		// Validate before anything moves, so a failed replace leaves `child` in place.
		// oxlint-disable-next-line typescript/no-this-alias -- This cursor walks the parent's ancestry.
		for (let current: Node | null = this; current; current = current.parentNode) {
			if (current === node) {
				throw new DOMException(
					'cannot add an ancestor Node to its descendant',
					'HierarchyRequestError',
				);
			}
		}
		if (child.parentNode !== this) {
			throw new DOMException(
				'The node to be replaced is not a child of this node',
				'NotFoundError',
			);
		}
		let reference = child.nextSibling;
		if (reference === node) {
			reference = node.nextSibling;
		}
		const previousSibling = child.previousSibling;
		const addedNodes = node instanceof DocumentFragment ? node.childNodes.slice() : [node];
		if (node instanceof DocumentFragment) {
			if (addedNodes.length > 0) {
				queueMutationRecord({ type: 'childList', target: node, removedNodes: addedNodes });
			}
		} else if (node.parentNode) {
			// Adopting `node` removes it from its old parent first, with a record of its own.
			node.parentNode.removeChild(node);
		}
		const removedNodes = child.parentNode === this ? [child] : [];
		withoutMutationRecords(() => {
			if (removedNodes.length > 0) {
				this.removeChild(child);
			}
			this.insertBefore(node, reference);
		});
		queueMutationRecord({
			type: 'childList',
			target: this,
			addedNodes,
			removedNodes,
			previousSibling,
			nextSibling: reference,
		});
		return child;
	}

	insertBefore(node: Node, anchor: Node | null): Node {
		// oxlint-disable-next-line typescript/no-this-alias -- This cursor walks the insertion parent's ancestry.
		for (let current: Node | null = this; current; current = current.parentNode) {
			if (current === node) {
				throw new DOMException(
					'cannot add an ancestor Node to its descendant',
					'HierarchyRequestError',
				);
			}
		}

		if (anchor && anchor.parentNode !== this) {
			throw new DOMException('Anchor is not a child of this node', 'NotFoundError');
		}

		if (node === this) {
			throw new DOMException('cannot make a Node a child of itself', 'HierarchyRequestError');
		}

		if (node instanceof DocumentFragment) {
			const children = node.childNodes.slice();
			if (children.length === 0) {
				return node;
			}
			// The fragment's children leave it before they arrive, as the DOM's insert does.
			queueMutationRecord({ type: 'childList', target: node, removedNodes: children });
			withoutMutationRecords(() => {
				for (const child of children) {
					this.insertBefore(child, anchor);
				}
			});
			// One record for the whole fragment, as the DOM's insert does.
			queueMutationRecord({
				type: 'childList',
				target: this,
				addedNodes: children,
				previousSibling: children[0]!.previousSibling,
				nextSibling: anchor,
			});
			return node;
		}

		if (node === anchor) {
			return node;
		}
		const document = this instanceof Document ? this : this.ownerDocument;
		if (document && node.ownerDocument !== document) {
			document.adoptNode(node);
		}
		if (node.parentNode) {
			if (node.parentNode === this) {
				const currentIndex = this.childNodes.indexOf(node);
				this.#childNodes.splice(currentIndex, 1);
				queueMutationRecord({
					type: 'childList',
					target: this,
					removedNodes: [node],
					previousSibling: this.#childNodes[currentIndex - 1] ?? null,
					nextSibling: this.#childNodes[currentIndex] ?? null,
				});
			} else {
				node.parentNode.removeChild(node);
			}
		}
		const index = anchor ? this.#childNodes.indexOf(anchor) : this.#childNodes.length;
		this.#childNodes.splice(index, 0, node);

		node.#parentNode = this;
		queueMutationRecord({
			type: 'childList',
			target: this,
			addedNodes: [node],
			previousSibling: this.#childNodes[index - 1] ?? null,
			nextSibling: anchor,
		});
		// Mark the new parent even if the child was already dirty while detached.
		this.notify([this, node]);
		optionsChanged(this, { child: node, inserted: true });
		radiosInserted(node);

		return node;
	}
}

Object.setPrototypeOf(Node, EventTarget);
Object.setPrototypeOf(Node.prototype, EventTarget.prototype);

export interface ParentNode extends Node {
	readonly children: HTMLCollection;
	readonly firstElementChild: Element | null;
	readonly lastElementChild: Element | null;
	readonly childElementCount: number;
	querySelector(selector: string): Element | null;
	querySelectorAll(selector: string): Element[];
	append(...nodes: (Node | string)[]): void;
	prepend(...nodes: (Node | string)[]): void;
	replaceChildren(...nodes: (Node | string)[]): void;
}

/** Convert nodes and strings into one node, as the ParentNode and ChildNode methods take them. */
function convertNodesIntoNode(document: Document, nodes: (Node | string)[]): Node {
	const converted = nodes.map((node) =>
		node instanceof Node ? node : document.createTextNode(`${node}`),
	);
	if (converted.length === 1) {
		return converted[0]!;
	}
	const fragment = document.createDocumentFragment();
	for (const node of converted) {
		fragment.appendChild(node);
	}
	return fragment;
}

export const ParentNode = createMixin<ParentNode, Constructor<Node>>((Base) => {
	abstract class ParentNodeMixin extends Base {
		#children?: HTMLCollection;

		get children(): HTMLCollection {
			return (this.#children ??= new HTMLCollection(() =>
				this.childNodes.filter((node) => node instanceof Element),
			));
		}

		get firstElementChild(): Element | null {
			return this.childNodes.find((node) => node instanceof Element) ?? null;
		}

		get lastElementChild(): Element | null {
			return this.childNodes.findLast((node) => node instanceof Element) ?? null;
		}

		get childElementCount(): number {
			return this.children.length;
		}

		querySelector(selector: string): Element | null {
			if (arguments.length === 0) {
				throw new TypeError('querySelector requires a selector');
			}
			return querySelector(this, {
				selector: `${selector}`,
				scope: this instanceof Document ? this.documentElement : this,
			});
		}

		querySelectorAll(selector: string): Element[] {
			if (arguments.length === 0) {
				throw new TypeError('querySelectorAll requires a selector');
			}
			return querySelectorAll(this, {
				selector: `${selector}`,
				scope: this instanceof Document ? this.documentElement : this,
			});
		}

		append(...nodes: (Node | string)[]): void {
			const document = this instanceof Document ? this : this.ownerDocument!;
			this.appendChild(convertNodesIntoNode(document, nodes));
		}

		prepend(...nodes: (Node | string)[]): void {
			const document = this instanceof Document ? this : this.ownerDocument!;
			this.insertBefore(convertNodesIntoNode(document, nodes), this.firstChild);
		}

		replaceChildren(...nodes: (Node | string)[]): void {
			const document = this instanceof Document ? this : this.ownerDocument!;
			replaceAll(this, convertNodesIntoNode(document, nodes));
		}
	}
	return ParentNodeMixin;
});

export interface ChildNode extends Node {
	before(...nodes: (Node | string)[]): void;
	after(...nodes: (Node | string)[]): void;
	replaceWith(...nodes: (Node | string)[]): void;
}

/** DocumentType, Element and CharacterData: nodes that sit in a parent's children. */
export const ChildNode = createMixin<ChildNode, Constructor<Node>>((Base) => {
	abstract class ChildNodeMixin extends Base {
		before(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			let previous = this.previousSibling;
			while (previous && nodes.includes(previous)) previous = previous.previousSibling;
			const node = convertNodesIntoNode(this.ownerDocument!, nodes);
			parent.insertBefore(node, previous ? previous.nextSibling : parent.firstChild);
		}

		after(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			let next = this.nextSibling;
			while (next && nodes.includes(next)) next = next.nextSibling;
			parent.insertBefore(convertNodesIntoNode(this.ownerDocument!, nodes), next);
		}

		replaceWith(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			let next = this.nextSibling;
			while (next && nodes.includes(next)) next = next.nextSibling;
			const node = convertNodesIntoNode(this.ownerDocument!, nodes);
			if (this.parentNode === parent) {
				parent.replaceChild(node, this);
			} else {
				parent.insertBefore(node, next);
			}
		}
	}
	return ChildNodeMixin;
});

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
		const namespaceURI = namespace == null ? null : `${namespace}` || null;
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

/** Reads an element's attributes without exposing them the way `Element.attributes` does. */
let attributesOf: (element: Element) => NamedNodeMap;

/** Documents only the fragment parser builds in. Their nodes have never been laid out. */
const parserDocuments = new WeakSet<Document>();

/**
 * @internal
 * Creates a document for the fragment parser to build in. It notifies nobody, and nodes adopted out of it need no
 * change marks.
 */
export function createParserDocument(): HTMLDocument {
	const document = new HTMLDocument(() => {});
	parserDocuments.add(document);
	// Parsed templates keep their contents in the parser document too, so the parse adopts nothing.
	templateContentsOwners.set(document, document);
	return document;
}

/** Each document's template contents owner. A contents owner is its own, so nested templates share it. */
const templateContentsOwners = new WeakMap<Document, Document>();

/**
 * The [document](https://html.spec.whatwg.org/multipage/scripting.html#appropriate-template-contents-owner-document)
 * that holds the contents of `document`'s templates. Nobody renders it, so edits to template contents notify nobody.
 */
function templateContentsOwner(document: Document): Document {
	let owner = templateContentsOwners.get(document);
	if (!owner) {
		owner =
			document instanceof HTMLDocument ? new HTMLDocument(() => {}) : new XMLDocument(() => {});
		templateContentsOwners.set(document, owner);
		templateContentsOwners.set(owner, owner);
	}
	return owner;
}

/** The DOM keeps `ownerDocument` readonly to script; adoption is the one place that changes it. */
type NodeDocument = { ownerDocument: Document | null };

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class Document extends mixin(Node, [ParentNode]) {
	declare readonly ownerDocument: null;

	readonly implementation: DOMImplementation;
	readonly #forms = new HTMLCollection(() =>
		findElements(
			Array.from(this.childNodes),
			(element) => element.namespaceURI === HTML_NS && element.localName === 'form',
		),
	);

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

	getSelection(): Selection | null {
		return getSelection(this);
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
		for (const child of this.childNodes) {
			if (child instanceof DocumentType) {
				return child;
			}
		}
		return null;
	}

	get documentElement(): Element | null {
		for (const child of this.childNodes) {
			if (child instanceof Element) {
				return child;
			}
		}
		return null;
	}

	get forms(): HTMLCollection {
		return this.#forms;
	}

	get title(): string {
		const root = this.documentElement;
		const element = isElement(root, SVG_SVG)
			? childElement(root, SVG_TITLE)
			: findElement(Array.from(this.childNodes), (node) => isElement(node, HTML_TITLE));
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
			element = findElement(Array.from(this.childNodes), (node) => isElement(node, HTML_TITLE));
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
			findElements(Array.from(this.childNodes), (element) => {
				const elementName =
					element.prefix === null ? element.localName : `${element.prefix}:${element.localName}`;
				return (
					name === '*' ||
					elementName ===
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
		return findElement(Array.from(this.childNodes), (element) => element.id === name);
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
		const namespaceURI = namespace == null ? null : `${namespace}` || null;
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
		const namespaceURI = namespace == null ? null : `${namespace}` || null;
		const name = `${qualifiedName}`;
		const { prefix, localName } = validateAttributeNamespace(namespaceURI, name);
		return new Attr(this, localName, { namespaceURI, prefix });
	}

	createTextNode(data: string): Text {
		return new Text(this, String(data));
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
		return new CDATASection(this, content);
	}

	createDocumentFragment(): DocumentFragment {
		return new DocumentFragment(this);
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
		if (node instanceof HTMLInputElement) {
			cloneInput(node, copy as HTMLInputElement);
		}
		if (subtree) {
			if (node instanceof HTMLTemplateElement) {
				const { content } = copy as HTMLTemplateElement;
				for (const child of node.content.childNodes) {
					content.appendChild(content.ownerDocument.importNode(child, true));
				}
			}
			for (const child of node.childNodes) {
				copy.appendChild(this.importNode(child, true));
			}
		}
		return copy;
	}

	#copy(node: Node): Node {
		if (node instanceof Element) {
			const copy = createElementUnchecked(this, node);
			const attributes = attributesOf(node);
			for (let index = 0; index < attributes.length; index++) {
				copy.setAttributeNodeNS(this.#copy(attributes.item(index)!) as Attr);
			}
			return copy;
		}
		if (node instanceof Attr) {
			const { localName, namespaceURI, prefix, value } = node;
			return new Attr(this, localName, { namespaceURI, prefix, value });
		}
		if (node instanceof CDATASection) {
			return new CDATASection(this, node.data);
		}
		if (node instanceof Text) {
			return new Text(this, node.data);
		}
		if (node instanceof Comment) {
			return new Comment(this, node.data);
		}
		if (node instanceof ProcessingInstruction) {
			return new ProcessingInstruction(this, node.target, node.data);
		}
		if (node instanceof DocumentType) {
			const { name, publicId, systemId } = node;
			return new DocumentType({ owner: this, name, publicId, systemId });
		}
		if (node instanceof DocumentFragment) {
			return new DocumentFragment(this);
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
				const attributes = attributesOf(current);
				for (let attr = 0; attr < attributes.length; attr++) {
					(attributes.item(attr) as NodeDocument).ownerDocument = this;
				}
			}
			if (current instanceof HTMLTemplateElement) {
				templateContentsOwner(this).adoptNode(current.content);
			}
			for (const child of current.childNodes) {
				moved.push(child);
			}
		}
		if (!parserDocuments.has(previous)) {
			this.notify(moved);
		}
		return node;
	}

	createComment(data: string): Text {
		return new Comment(this, String(data));
	}

	createProcessingInstruction(target: string, data: string): ProcessingInstruction {
		return new ProcessingInstruction(this, target, data);
	}
}

export class DocumentFragment extends mixin(Node, [ParentNode]) {
	declare readonly ownerDocument: Document;

	constructor(owner: Document) {
		super(owner);
	}

	get nodeType(): number {
		return Node.DOCUMENT_FRAGMENT_NODE;
	}

	get nodeName(): string {
		return '#document-fragment';
	}

	override get textContent(): string {
		return getTextContent(this);
	}

	override set textContent(value: string | null) {
		setTextContent(this, value == null ? '' : `${value}`);
	}
}

export class DocumentType extends mixin(Node, [ChildNode]) {
	declare readonly ownerDocument: Document;

	readonly name: string;
	readonly publicId: string;
	readonly systemId: string;

	constructor(options: { owner: Document; name: string; publicId: string; systemId: string }) {
		super(options.owner);
		this.name = options.name;
		this.publicId = options.publicId;
		this.systemId = options.systemId;
	}

	get nodeType(): number {
		return Node.DOCUMENT_TYPE_NODE;
	}

	get nodeName(): string {
		return this.name;
	}
}

/** Mirrors the DOM spec's attribute change steps: https://dom.spec.whatwg.org/#concept-element-attributes-change-ext */
// oxlint-disable-next-line bombshell-dev/max-params -- Mirrors the spec's attribute change steps (attribute, value, old value).
function attributeChanged(attr: Attr, value: string | null, oldValue: string | null): void {
	const element = attr.ownerElement;
	if (element === null) {
		return;
	}
	queueMutationRecord({
		type: 'attributes',
		target: element,
		attributeName: attr.localName,
		attributeNamespace: attr.namespaceURI,
		oldValue,
	});
	if (attr.namespaceURI !== null) {
		return;
	}
	switch (attr.localName) {
		case 'inert':
			if (value !== null && element instanceof HTMLElement) {
				const document = element.ownerDocument;
				const activeElement = getActiveElement(document);
				if (activeElement && element.contains(activeElement)) {
					transitionActiveElement(document, null);
				}
			}
			break;
		case 'style':
			element.style.cssText = value ?? '';
			break;
		case 'selected':
			if (element instanceof HTMLOptionElement && !optionState(element).dirty) {
				setSelectedness(element, value !== null);
				const select = owningSelect(element);
				if (select) resetSelect(select);
			}
			break;
		case 'multiple':
		case 'size':
			if (element instanceof HTMLSelectElement) resetSelect(element);
			break;
		case 'checked':
			if (element instanceof HTMLInputElement) checkedAttributeChanged(element);
			break;
		case 'type':
		case 'name':
		case 'form':
			if (element instanceof HTMLInputElement) radioGroupChanged(element);
			break;
	}
}

export class Element extends mixin(Node, [ParentNode, ChildNode]) {
	declare readonly ownerDocument: Document;

	readonly style: StyleDeclaration;
	readonly localName: string;
	readonly namespaceURI: string | null;
	readonly prefix: string | null;

	readonly #attributes: NamedNodeMap;
	readonly #qualifiedName: string;
	/** The uppercased qualified name of an HTML element, which it uses as its name only in an HTML document. */
	readonly #htmlName: string | null;

	static {
		attributesOf = (element) => element.#attributes;
	}

	constructor(
		owner: Document,
		localName: string,
		{ namespaceURI = HTML_NS, prefix = null }: Partial<ElementNamespace> = {},
	) {
		super(owner);
		this.style = new StyleDeclaration(() => this.notify([this]));
		this.localName = localName;
		this.namespaceURI = namespaceURI;
		this.prefix = prefix;
		this.#qualifiedName = prefix === null ? localName : `${prefix}:${localName}`;
		this.#htmlName = namespaceURI === HTML_NS ? asciiUppercase(this.#qualifiedName) : null;
		this.#attributes = new NamedNodeMap({
			ownerElement: this,
			createAttribute: (name, namespace) => new Attr(this.ownerDocument, name, namespace),
			attributeChanged,
		});
	}

	get nodeType(): number {
		return Node.ELEMENT_NODE;
	}

	get nodeName(): string {
		return this.#htmlName !== null && this.ownerDocument instanceof HTMLDocument
			? this.#htmlName
			: this.#qualifiedName;
	}

	get tagName(): string {
		return this.nodeName;
	}

	get innerHTML(): string {
		return serialize(this);
	}

	set innerHTML(value: string | null) {
		// Parse fully before touching the children, so a parse error leaves them in place.
		const fragment = parseFragment(this, value === null ? '' : `${value}`);
		replaceAll(this instanceof HTMLTemplateElement ? this.content : this, fragment);
	}

	get outerHTML(): string {
		return serializeOuter(this);
	}

	matches(selector: string): boolean {
		if (arguments.length === 0) {
			throw new TypeError('matches requires a selector');
		}
		return compile(`${selector}`, this)(this);
	}

	override get textContent(): string {
		return getTextContent(this);
	}

	override set textContent(value: string | null) {
		setTextContent(this, value == null ? '' : `${value}`);
	}

	get attributes(): NamedNodeMap {
		return exposeAttributes(this.#attributes);
	}

	getAttribute(name: string): string | null {
		return this.#attributes.getNamedItem(name)?.value ?? null;
	}

	hasAttribute(name: string): boolean {
		if (arguments.length === 0) {
			throw new TypeError('hasAttribute requires an attribute name');
		}
		return this.#attributes.getNamedItem(name) !== null;
	}

	setAttribute(name: string, value: string): void {
		this.#attributes.setAttribute(name, value);
	}

	getAttributeNS(namespace: string | null, localName: string): string | null {
		if (arguments.length < 2) {
			throw new TypeError('getAttributeNS requires a namespace and local name');
		}
		return this.#attributes.getNamedItemNS(namespace, localName)?.value ?? null;
	}

	setAttributeNS(namespace: string | null, qualifiedName: string, value: string): void {
		if (arguments.length < 3) {
			throw new TypeError('setAttributeNS requires a namespace, qualified name, and value');
		}
		this.#attributes.setAttributeNS(namespace, qualifiedName, value);
	}

	hasAttributeNS(namespace: string | null, localName: string): boolean {
		return this.#attributes.getNamedItemNS(namespace, localName) !== null;
	}

	getAttributeNode(name: string): Attr | null {
		return this.#attributes.getNamedItem(name);
	}

	getAttributeNodeNS(namespace: string | null, localName: string): Attr | null {
		return this.#attributes.getNamedItemNS(namespace, localName);
	}

	setAttributeNode(attribute: Attr): Attr | null {
		return this.#attributes.setNamedItem(attribute);
	}

	setAttributeNodeNS(attribute: Attr): Attr | null {
		return this.#attributes.setNamedItemNS(attribute);
	}

	removeAttribute(name: string): void {
		this.#attributes.removeAttribute(name);
	}

	removeAttributeNS(namespace: string | null, localName: string): void {
		this.#attributes.removeAttributeNS(namespace, localName);
	}

	removeAttributeNode(attribute: Attr): Attr {
		return this.#attributes.removeAttributeNode(attribute);
	}

	getAttributeNames(): string[] {
		return this.#attributes.getAttributeNames();
	}

	toggleAttribute(name: string, force?: boolean): boolean {
		return this.#attributes.toggleAttribute(name, force);
	}

	get id(): string {
		return this.#attributes.getNamedItemNS(null, 'id')?.value ?? '';
	}

	set id(value: string) {
		this.#attributes.setAttributeNS(null, 'id', value);
	}

	#classList: DOMTokenList | undefined;

	/** The tokens of the `class` attribute. https://dom.spec.whatwg.org/#dom-element-classlist */
	get classList(): DOMTokenList {
		return (this.#classList ??= new DOMTokenList(this, 'class'));
	}

	set classList(value: string) {
		this.classList.value = value;
	}

	/** Reflects the `class` attribute. https://dom.spec.whatwg.org/#dom-element-classname */
	get className(): string {
		return this.#attributes.getNamedItemNS(null, 'class')?.value ?? '';
	}

	set className(value: string) {
		this.#attributes.setAttributeNS(null, 'class', `${value}`);
	}
}

export class Attr extends Node {
	declare readonly ownerDocument: Document;

	readonly localName: string;
	readonly namespaceURI: string | null;
	readonly prefix: string | null;
	ownerElement: Element | null;
	readonly specified = true;

	#value: string;

	constructor(
		owner: Document,
		localName: string,
		{
			namespaceURI = null,
			prefix = null,
			ownerElement = null,
			value = '',
		}: Partial<ElementNamespace> & { ownerElement?: Element | null; value?: string } = {},
	) {
		super(owner);
		this.localName = localName;
		this.namespaceURI = namespaceURI;
		this.prefix = prefix;
		this.ownerElement = ownerElement;
		this.#value = value;
	}

	protected override notify(nodes: Iterable<Node>): void {
		this.ownerElement?.ownerDocument.notify(nodes);
	}

	get nodeType(): number {
		return Node.ATTRIBUTE_NODE;
	}

	get nodeName(): string {
		return this.name;
	}

	get name(): string {
		return this.prefix === null ? this.localName : `${this.prefix}:${this.localName}`;
	}

	get value(): string {
		return this.#value;
	}

	set value(value: string) {
		const normal = `${value}`;
		const oldValue = this.#value;
		this.#value = normal;
		// Setting a value changes the attribute, with a mutation record, even when it is the same.
		// https://dom.spec.whatwg.org/#concept-element-attributes-change
		attributeChanged(this, normal, oldValue);
		if (oldValue !== normal) {
			this.notify([this.ownerElement ?? this]);
		}
	}

	override get nodeValue(): string {
		return this.value;
	}

	override get textContent(): string {
		return this.value;
	}
}

export abstract class CharacterData extends mixin(Node, [ChildNode]) {
	declare readonly ownerDocument: Document;

	#data: string;
	constructor(owner: Document, data: string) {
		super(owner);
		this.#data = data;
	}

	get data(): string {
		return this.#data;
	}

	set data(data: string) {
		const normal = data === null ? '' : String(data);
		if (normal !== this.data) {
			const oldValue = this.#data;
			this.#data = normal;
			queueMutationRecord({ type: 'characterData', target: this, oldValue });
			this.notify([this]);
		}
	}

	override get nodeValue(): string {
		return this.data;
	}

	override set nodeValue(value: string | null) {
		this.data = value ?? '';
	}

	override get textContent(): string {
		return this.data;
	}

	override set textContent(value: string | null) {
		this.data = value ?? '';
	}

	get length(): number {
		return this.data.length;
	}
}

export class Text extends CharacterData {
	get nodeType(): number {
		return Node.TEXT_NODE;
	}

	get nodeName(): string {
		return '#text';
	}
}

export class CDATASection extends Text {
	override get nodeType(): number {
		return Node.CDATA_SECTION_NODE;
	}

	override get nodeName(): string {
		return '#cdata-section';
	}
}

export class Comment extends CharacterData {
	get nodeType(): number {
		return Node.COMMENT_NODE;
	}

	get nodeName(): string {
		return '#comment';
	}
}

export class ProcessingInstruction extends CharacterData {
	readonly target: string;

	constructor(owner: Document, target: string, data: string) {
		super(owner, data);
		this.target = target;
	}

	get nodeType(): number {
		return Node.PROCESSING_INSTRUCTION_NODE;
	}

	get nodeName(): string {
		return this.target;
	}
}

interface ElementNamespace {
	namespaceURI: string | null;
	prefix: string | null;
}

/** Events */

export interface EventListener {
	(this: EventTarget, event: Event): void;
}

export interface EventOptions {
	bubbles?: boolean;
	cancelable?: boolean;
	composed?: boolean;
}

export class FocusEvent extends Event {
	override readonly type: 'focus' | 'focusin' | 'focusout' | 'blur';
	readonly relatedTarget: Element | null;

	constructor(
		type: 'focus' | 'focusin' | 'focusout' | 'blur',
		options: { relatedTarget?: Element | null } = {},
	) {
		super(type, {
			bubbles: type === 'focusin' || type === 'focusout',
			cancelable: false,
		});
		this.type = type;
		this.relatedTarget = options.relatedTarget ?? null;
	}
}

export interface KeyboardEventInit extends EventOptions {
	key?: string;
	code?: string;
	keyCode?: number;
	charCode?: number;
	location?: number;
	repeat?: boolean;
	isComposing?: boolean;
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
}

export class KeyboardEvent extends Event {
	static readonly DOM_KEY_LOCATION_STANDARD = 0;
	static readonly DOM_KEY_LOCATION_LEFT = 1;
	static readonly DOM_KEY_LOCATION_RIGHT = 2;
	static readonly DOM_KEY_LOCATION_NUMPAD = 3;

	readonly DOM_KEY_LOCATION_STANDARD = KeyboardEvent.DOM_KEY_LOCATION_STANDARD;
	readonly DOM_KEY_LOCATION_LEFT = KeyboardEvent.DOM_KEY_LOCATION_LEFT;
	readonly DOM_KEY_LOCATION_RIGHT = KeyboardEvent.DOM_KEY_LOCATION_RIGHT;
	readonly DOM_KEY_LOCATION_NUMPAD = KeyboardEvent.DOM_KEY_LOCATION_NUMPAD;

	readonly #keyCode: number;
	readonly #charCode: number;
	readonly key: string;
	readonly code: string;
	readonly location: number;
	readonly repeat: boolean;
	readonly isComposing: boolean;
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;

	constructor(type: string, options: KeyboardEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('KeyboardEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.key = options.key === undefined ? '' : `${options.key}`;
		this.code = options.code === undefined ? '' : `${options.code}`;
		this.#keyCode = (options.keyCode ?? 0) >>> 0;
		this.#charCode = (options.charCode ?? 0) >>> 0;
		this.location = (options.location ?? 0) >>> 0;
		this.repeat = Boolean(options.repeat);
		this.isComposing = Boolean(options.isComposing);
		this.altKey = Boolean(options.altKey);
		this.ctrlKey = Boolean(options.ctrlKey);
		this.metaKey = Boolean(options.metaKey);
		this.shiftKey = Boolean(options.shiftKey);
	}

	get keyCode(): number {
		return this.#keyCode;
	}

	get charCode(): number {
		return this.#charCode;
	}

	getModifierState(key: string): boolean {
		switch (key) {
			case 'Alt':
				return this.altKey;
			case 'Control':
				return this.ctrlKey;
			case 'Meta':
				return this.metaKey;
			case 'Shift':
				return this.shiftKey;
			default:
				return false;
		}
	}
}

export interface InputEventInit extends EventOptions {
	data?: string | null;
	inputType?: string;
	isComposing?: boolean;
}

export class InputEvent extends Event {
	readonly data: string | null;
	readonly inputType: string;
	readonly isComposing: boolean;

	constructor(type: string, options: InputEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('InputEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.data = options.data == null ? null : `${options.data}`;
		this.inputType = options.inputType === undefined ? '' : `${options.inputType}`;
		this.isComposing = Boolean(options.isComposing);
	}
}

/* HTML */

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
		if (root instanceof HTMLHtmlElement) {
			for (const child of root.childNodes) {
				if (child instanceof HTMLHeadElement) {
					return child;
				}
			}
		}
		return null;
	}

	get body(): HTMLBodyElement | null {
		const root = this.documentElement;
		if (root && root instanceof HTMLHtmlElement) {
			for (const child of root.childNodes) {
				if (child instanceof HTMLBodyElement) {
					return child;
				}
			}
		}
		return null;
	}
}

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class HTMLElement extends Element {
	#dataset = new DOMStringMap(this);

	get dataset(): DOMStringMap {
		return this.#dataset;
	}

	get tabIndex(): number {
		return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? -1;
	}

	set tabIndex(value: number) {
		this.setAttributeNS(null, 'tabindex', String(value | 0));
	}

	get inert(): boolean {
		return this.hasAttributeNS(null, 'inert');
	}

	set inert(value: boolean) {
		if (value) {
			this.setAttributeNS(null, 'inert', '');
		} else {
			this.removeAttributeNS(null, 'inert');
		}
	}

	focus(): void {
		if (isFocusable(this)) {
			transitionActiveElement(this.ownerDocument, this);
		}
	}

	blur(): void {
		if (!this.isConnected) {
			return;
		} else if (this === this.ownerDocument.activeElement) {
			transitionActiveElement(this.ownerDocument, null);
		}
	}
}

// Each on* property is an accessor on the prototype; these interfaces type them.
export interface HTMLElement extends GlobalEventHandlers {}
export interface Document extends GlobalEventHandlers {}

defineEventHandlers(HTMLElement.prototype, globalEventHandlers);
defineEventHandlers(Document.prototype, globalEventHandlers);

export interface Focusable extends HTMLElement {}

export const Focusable = createMixin<Focusable, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base {
			override get tabIndex(): number {
				return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? 0;
			}

			override set tabIndex(value: number) {
				super.tabIndex = value;
			}
		},
);

export interface Disablable extends HTMLElement {
	disabled: boolean;
}

export const Disablable = createMixin<Disablable, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base implements Disablable {
			get disabled(): boolean {
				return this.hasAttributeNS(null, 'disabled');
			}

			set disabled(value: boolean) {
				if (value) {
					this.setAttributeNS(null, 'disabled', '');
				} else {
					this.removeAttributeNS(null, 'disabled');
				}
			}
		},
);

export class HTMLHtmlElement extends HTMLElement {}

export class HTMLHeadElement extends HTMLElement {}

export class HTMLTitleElement extends HTMLElement {
	get text(): string {
		return childTextContent(this);
	}

	set text(value: string) {
		setTextContent(this, `${value}`);
	}
}

export class HTMLBodyElement extends HTMLElement {}

export class HTMLSpanElement extends HTMLElement {}

export class HTMLDivElement extends HTMLElement {}

export class HTMLParagraphElement extends HTMLElement {}

export class HTMLAnchorElement extends mixin(HTMLElement, [Focusable]) {}

export class HTMLButtonElement extends mixin(HTMLElement, [Disablable, Focusable]) {
	/** The form owner, defined on the prototype below. */
	declare readonly form: HTMLFormElement | null;
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;
	/** Reflects the `value` attribute, defined on the prototype below. */
	declare value: string;
}

function insertText(
	input: HTMLInputElement,
	...args: [text: string, range: { start: number; end: number }]
): void {
	Reflect.get(input, Symbol.for('insertText')).call(input, ...args);
}

function moveInputCaret(input: HTMLInputElement, ...args: [key: ArrowKey, extend?: boolean]): void {
	Reflect.get(input, Symbol.for('moveCaret')).call(input, ...args);
}

let resetInput: (input: HTMLInputElement) => void;
let cloneInput: (input: HTMLInputElement, copy: HTMLInputElement) => void;
let checkedAttributeChanged: (input: HTMLInputElement) => void;
let radioGroupChanged: (input: HTMLInputElement) => void;

export class HTMLInputElement extends mixin(HTMLElement, [Disablable, Focusable]) {
	static {
		// The reset algorithm: drop the dirty value and checkedness, so both follow their attributes.
		resetInput = (input) => {
			input.#value = null;
			input.#dirtyCheckedness = false;
			const end = input.value.length;
			input.#setSelectionRange(end, end, 'none', false);
			input.#setCheckedness(input.defaultChecked);
			input.notify([input]);
		};
		// The cloning steps: the copy keeps the value, checkedness and their dirty flags.
		cloneInput = (input, copy) => {
			copy.#value = input.#value;
			copy.#checkedness = input.#checkedness;
			copy.#dirtyCheckedness = input.#dirtyCheckedness;
			syncCheckedState(copy);
		};
		// Until checkedness is dirty, the `checked` attribute sets it.
		checkedAttributeChanged = (input) => {
			if (!input.#dirtyCheckedness) {
				input.#setCheckedness(input.defaultChecked);
			}
		};
		// A checked radio button whose group changed unchecks the rest of its new group.
		radioGroupChanged = (input) => {
			syncCheckedState(input);
			input.#uncheckGroup();
		};
	}

	#value: string | null = null;
	#selectionStart = 0;
	#selectionEnd = 0;
	#selectionDirection: SelectionDirection = 'none';
	#selectionChangeQueued = false;

	get type(): string {
		const type = asciiLowercase(this.getAttributeNS(null, 'type') ?? 'text');
		return inputTypes.has(type) ? type : 'text';
	}

	set type(value: string) {
		this.setAttributeNS(null, 'type', value);
	}

	get defaultValue(): string {
		return this.getAttributeNS(null, 'value') ?? '';
	}

	set defaultValue(value: string) {
		this.setAttributeNS(null, 'value', value);
	}

	get value(): string {
		return this.#value ?? this.#sanitizeValue(this.defaultValue);
	}

	set value(value: string) {
		const previous = this.value;
		this.#value = this.#sanitizeValue(value === null ? '' : `${value}`);
		if (this.#value !== previous) {
			this.#setSelectionRange(this.#value.length, this.#value.length, 'none', false);
			this.notify([this]);
		}
	}

	#checkedness = false;
	/** Once checkedness is dirty, the `checked` attribute no longer changes it. */
	#dirtyCheckedness = false;
	/** The form owner, defined on the prototype below. */
	declare readonly form: HTMLFormElement | null;
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;

	get defaultChecked(): boolean {
		return this.hasAttributeNS(null, 'checked');
	}

	set defaultChecked(value: boolean) {
		this.toggleAttribute('checked', Boolean(value));
	}

	/**
	 * The input's checkedness. Setting it makes it dirty, so the `checked` attribute stops
	 * changing it, and checking a radio button unchecks the others in its group.
	 * https://html.spec.whatwg.org/multipage/input.html#dom-input-checked
	 */
	get checked(): boolean {
		return this.#checkedness;
	}

	set checked(value: boolean) {
		this.#dirtyCheckedness = true;
		this.#setCheckedness(Boolean(value));
	}

	#setCheckedness(value: boolean): void {
		const previous = this.#checkedness;
		this.#checkedness = value;
		syncCheckedState(this);
		this.#uncheckGroup();
		if (value !== previous) {
			this.notify([this]);
		}
	}

	/**
	 * A checked radio button unchecks the others in its group, without making them dirty.
	 * https://html.spec.whatwg.org/multipage/input.html#radio-button-state-(type=radio)
	 */
	#uncheckGroup(): void {
		if (!this.#checkedness || this.type !== 'radio') {
			return;
		}
		for (const other of radioGroup(this)) {
			if (other !== this && other.#checkedness) {
				other.#checkedness = false;
				syncCheckedState(other);
				this.notify([other]);
			}
		}
	}

	get readOnly(): boolean {
		return this.hasAttributeNS(null, 'readonly');
	}

	set readOnly(value: boolean) {
		this.toggleAttribute('readonly', Boolean(value));
	}

	get selectionStart(): number | null {
		return textInputTypes.has(this.type) ? Math.min(this.#selectionStart, this.value.length) : null;
	}

	set selectionStart(value: number | null) {
		const start = (value ?? 0) >>> 0;
		this.setSelectionRange(
			start,
			Math.max(start, this.selectionEnd ?? 0),
			this.#selectionDirection,
		);
	}

	get selectionEnd(): number | null {
		return textInputTypes.has(this.type) ? Math.min(this.#selectionEnd, this.value.length) : null;
	}

	set selectionEnd(value: number | null) {
		this.setSelectionRange(this.selectionStart ?? 0, (value ?? 0) >>> 0, this.#selectionDirection);
	}

	get selectionDirection(): SelectionDirection | null {
		return textInputTypes.has(this.type) ? this.#selectionDirection : null;
	}

	set selectionDirection(value: string | null) {
		this.setSelectionRange(this.selectionStart ?? 0, this.selectionEnd ?? 0, `${value}`);
	}

	setSelectionRange(start: number, end: number, direction = 'none'): void {
		if (arguments.length < 2) {
			throw new TypeError('setSelectionRange requires a start and end');
		}
		start = start >>> 0;
		end = end >>> 0;
		direction = `${direction}`;
		this.#requireTextSelection();
		this.#setSelectionRange(start, end, direction);
	}

	select(): void {
		if (textInputTypes.has(this.type)) {
			this.#setSelectionRange(0, this.value.length);
		}
	}

	setRangeText(replacement: string): void;
	setRangeText(replacement: string, start: number, end: number, mode?: SelectionMode): void;
	setRangeText(
		replacement: string,
		start?: number,
		end?: number,
		mode: SelectionMode = 'preserve',
	): void {
		if (arguments.length === 0 || arguments.length === 2) {
			throw new TypeError(
				'setRangeText requires replacement text and either both endpoints or neither',
			);
		}
		replacement = `${replacement}`;
		start = arguments.length === 1 ? (this.selectionStart ?? 0) : start! >>> 0;
		end = arguments.length === 1 ? (this.selectionEnd ?? 0) : end! >>> 0;
		mode = `${mode}` as SelectionMode;
		if (!['select', 'start', 'end', 'preserve'].includes(mode)) {
			throw new TypeError('Invalid selection mode');
		}
		this.#requireTextSelection();
		const value = this.value;
		this.#value = value;
		if (start > end) {
			throw new DOMException('The start must not be greater than the end', 'IndexSizeError');
		}
		start = Math.min(start, value.length);
		end = Math.min(end, value.length);
		let selectionStart = this.selectionStart!;
		let selectionEnd = this.selectionEnd!;
		this.#value = this.#sanitizeValue(value.slice(0, start) + replacement + value.slice(end));
		const newEnd = start + replacement.length;
		switch (mode) {
			case 'select':
				selectionStart = start;
				selectionEnd = newEnd;
				break;
			case 'start':
				selectionStart = selectionEnd = start;
				break;
			case 'end':
				selectionStart = selectionEnd = newEnd;
				break;
			case 'preserve': {
				const delta = replacement.length - (end - start);
				if (selectionStart > end) {
					selectionStart += delta;
				} else if (selectionStart > start) {
					selectionStart = start;
				}
				if (selectionEnd > end) {
					selectionEnd += delta;
				} else if (selectionEnd > start) {
					selectionEnd = newEnd;
				}
				break;
			}
		}
		this.#setSelectionRange(selectionStart, selectionEnd);
		if (this.#value !== value) {
			this.notify([this]);
		}
	}

	[Symbol.for('insertText')](
		text: string,
		{ start, end } = { start: this.selectionStart!, end: this.selectionEnd! },
	): void {
		const value = this.value;
		this.#value = this.#sanitizeValue(value.slice(0, start) + text + value.slice(end));
		this.#setSelectionRange(start + text.length, start + text.length, 'none', false);
		this.notify([this]);
	}

	[Symbol.for('moveCaret')](key: ArrowKey, extend = false): void {
		const start = this.selectionStart!;
		const end = this.selectionEnd!;
		const direction = this.selectionDirection!;
		const backward = key === 'ArrowLeft' || key === 'ArrowUp';
		const anchor = direction === 'backward' || (direction === 'none' && backward) ? end : start;
		const focus = anchor === start ? end : start;
		let offset = extend ? focus : backward ? start : end;
		switch (key) {
			case 'ArrowLeft':
			case 'ArrowRight':
				if (extend || start === end) {
					offset = adjacentGraphemeOffset(this.value, { offset, direction: backward ? -1 : 1 });
				}
				break;
			case 'ArrowUp':
				offset = 0;
				break;
			case 'ArrowDown':
				offset = this.value.length;
				break;
		}
		if (!extend) {
			this.#setSelectionRange(offset, offset, 'none', false);
		} else if (offset !== focus) {
			this.#setSelectionRange(
				Math.min(anchor, offset),
				Math.max(anchor, offset),
				offset < anchor ? 'backward' : offset > anchor ? 'forward' : direction,
				offset !== anchor,
			);
		}
	}

	#requireTextSelection(): void {
		if (!textInputTypes.has(this.type)) {
			throw new DOMException(
				'This input type does not support text selection',
				'InvalidStateError',
			);
		}
	}

	#sanitizeValue(value: string): string {
		if (textInputTypes.has(this.type)) {
			value = value.replace(/[\r\n]/g, '');
		}
		return this.type === 'url' ? value.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '') : value;
	}

	#setSelectionRange(start: number, end: number, direction = 'none', fireSelect = true): void {
		end = Math.min(end, this.value.length);
		start = Math.min(start, end);
		const normalizedDirection =
			direction === 'forward' || direction === 'backward' ? direction : 'none';
		if (
			start === this.#selectionStart &&
			end === this.#selectionEnd &&
			normalizedDirection === this.#selectionDirection
		) {
			return;
		}
		this.#selectionStart = start;
		this.#selectionEnd = end;
		this.#selectionDirection = normalizedDirection;
		this.notify([this]);
		if (fireSelect) {
			setTimeout(() => {
				dispatch(this, { event: new Event('select', { bubbles: true }), isTrusted: true });
			}, 0);
		}
		if (!this.#selectionChangeQueued) {
			this.#selectionChangeQueued = true;
			setTimeout(() => {
				this.#selectionChangeQueued = false;
				dispatch(this, {
					event: new Event('selectionchange', { bubbles: true }),
					isTrusted: true,
				});
			}, 0);
		}
	}
}

export function editText(document: Document, event: KeyboardEvent): void {
	if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
		return;
	}
	const inputType =
		event.key === 'Backspace'
			? 'deleteContentBackward'
			: event.key === 'Delete'
				? 'deleteContentForward'
				: 'insertText';
	if (
		inputType === 'insertText' &&
		([...event.key].length !== 1 || /[\p{Cc}\p{Cs}]/u.test(event.key))
	) {
		return;
	}
	const target = getActiveElement(document);
	if (
		!(target instanceof HTMLInputElement) ||
		!isFocusable(target) ||
		target.readOnly ||
		target.selectionStart === null
	) {
		return;
	}
	const init = {
		data: inputType === 'insertText' ? event.key : null,
		inputType,
		bubbles: true,
		composed: true,
	};
	if (
		!dispatch(target, {
			event: new InputEvent('beforeinput', { ...init, cancelable: true }),
			isTrusted: true,
		})
	) {
		return;
	}
	if (!isFocusable(target) || target.readOnly || target.selectionStart === null) {
		return;
	}
	let start = target.selectionStart;
	let end = target.selectionEnd!;
	if (inputType !== 'insertText' && start === end) {
		if (inputType === 'deleteContentBackward') {
			start = adjacentGraphemeOffset(target.value, { offset: start, direction: -1 });
		} else {
			end = adjacentGraphemeOffset(target.value, { offset: end, direction: 1 });
		}
		if (start === end) {
			return;
		}
	}
	insertText(target, init.data ?? '', { start, end });
	dispatch(target, { event: new InputEvent('input', init), isTrusted: true });
}

export function moveCaret(document: Document, event: KeyboardEvent): void {
	if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
		return;
	}
	const target = getActiveElement(document);
	if (
		!(target instanceof HTMLInputElement) ||
		!isFocusable(target) ||
		target.selectionStart === null
	) {
		return;
	}
	switch (event.key) {
		case 'ArrowLeft':
		case 'ArrowRight':
		case 'ArrowUp':
		case 'ArrowDown':
			moveInputCaret(target, event.key, event.shiftKey);
			break;
	}
}

function adjacentGraphemeOffset(
	value: string,
	{ offset, direction }: { offset: number; direction: 1 | -1 },
): number {
	const segments = graphemes.segment(value);
	if (direction < 0) {
		return segments.containing(offset - 1)?.index ?? 0;
	}
	const segment = segments.containing(offset);
	return segment ? segment.index + segment.segment.length : value.length;
}

export class HTMLSelectElement extends mixin(HTMLElement, [Disablable, Focusable]) {
	/** The form owner, defined on the prototype below. */
	declare readonly form: HTMLFormElement | null;
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;
	#options?: HTMLOptionsCollection;
	#selectedOptions?: HTMLCollection;

	get type(): string {
		return this.multiple ? 'select-multiple' : 'select-one';
	}

	get multiple(): boolean {
		return this.hasAttributeNS(null, 'multiple');
	}

	set multiple(value: boolean) {
		this.toggleAttribute('multiple', !!value);
	}

	get size(): number {
		const size = Number.parseInt(this.getAttributeNS(null, 'size') ?? '', 10);
		return Number.isFinite(size) && size >= 0 ? size : 0;
	}

	set size(value: number) {
		this.setAttributeNS(null, 'size', `${value >>> 0}`);
	}

	/** The option children, and the option children of optgroup children, in tree order. */
	get options(): HTMLOptionsCollection {
		return (this.#options ??= new HTMLOptionsCollection(this));
	}

	get length(): number {
		return listOfOptions(this).length;
	}

	set length(value: number) {
		this.options.length = value;
	}

	item(index: number): Element | null {
		return listOfOptions(this)[index >>> 0] ?? null;
	}

	namedItem(name: string): Element | null {
		return this.options.namedItem(name);
	}

	add(
		element: HTMLOptionElement | HTMLOptGroupElement,
		before?: HTMLElement | number | null,
	): void {
		this.options.add(element, before);
	}

	override remove(index?: number): void {
		if (arguments.length === 0) {
			super.remove();
			return;
		}
		this.options.remove(index!);
	}

	get selectedOptions(): HTMLCollection {
		return (this.#selectedOptions ??= new HTMLCollection(() =>
			listOfOptions(this).filter((option) => selectedness(option)),
		));
	}

	get selectedIndex(): number {
		return listOfOptions(this).findIndex((option) => selectedness(option));
	}

	set selectedIndex(value: number) {
		const index = Number(value);
		for (const [i, option] of listOfOptions(this).entries()) {
			setSelectedness(option, false);
			if (i === index) {
				setSelectedness(option, true);
				optionState(option).dirty = true;
			}
		}
		this.notify([this]);
	}

	get value(): string {
		return listOfOptions(this).find((option) => selectedness(option))?.value ?? '';
	}

	set value(value: string) {
		const target = `${value}`;
		let found = false;
		for (const option of listOfOptions(this)) {
			setSelectedness(option, false);
			if (!found && option.value === target) {
				found = true;
				setSelectedness(option, true);
				optionState(option).dirty = true;
			}
		}
		this.notify([this]);
	}
}

export class HTMLOptionsCollection extends HTMLCollection {
	readonly #select: HTMLSelectElement;

	constructor(select: HTMLSelectElement) {
		super(() => listOfOptions(select));
		this.#select = select;
	}

	override get length(): number {
		return listOfOptions(this.#select).length;
	}

	override set length(value: number) {
		const length = value >>> 0;
		const options = listOfOptions(this.#select);
		if (length < options.length) {
			for (const option of options.slice(length)) option.remove();
			return;
		}
		const document = this.#select.ownerDocument;
		const fragment = document.createDocumentFragment();
		for (let i = options.length; i < length; i++)
			fragment.appendChild(document.createElement('option'));
		this.#select.appendChild(fragment);
	}

	get selectedIndex(): number {
		return this.#select.selectedIndex;
	}

	set selectedIndex(value: number) {
		this.#select.selectedIndex = value;
	}

	add(
		element: HTMLOptionElement | HTMLOptGroupElement,
		before?: HTMLElement | number | null,
	): void {
		if (!(element instanceof HTMLOptionElement || element instanceof HTMLOptGroupElement)) {
			throw new TypeError('add requires an option or optgroup');
		}
		const select = this.#select;
		if (element.contains(select)) {
			throw new DOMException('cannot add an ancestor of the select', 'HierarchyRequestError');
		}
		let reference: Node | null = null;
		if (typeof before === 'number') {
			reference = listOfOptions(select)[before] ?? null;
		} else if (before != null) {
			if (!select.contains(before)) {
				throw new DOMException('before is not a descendant of the select', 'NotFoundError');
			}
			reference = before;
		}
		if (reference === element) return;
		const parent = reference ? reference.parentNode! : select;
		parent.insertBefore(element, reference);
	}

	remove(index: number): void {
		listOfOptions(this.#select)[index]?.remove();
	}
}

interface OptionState {
	selectedness: boolean;
	dirty: boolean;
}

const optionStates = new WeakMap<HTMLOptionElement, OptionState>();

function optionState(option: HTMLOptionElement): OptionState {
	let state = optionStates.get(option);
	if (!state) {
		state = { selectedness: option.hasAttributeNS(null, 'selected'), dirty: false };
		optionStates.set(option, state);
	}
	return state;
}

function writeSelectedness(option: HTMLOptionElement, value: boolean): void {
	optionState(option).selectedness = value;
	syncCheckedState(option);
	if (value) {
		const select = owningSelect(option);
		if (select) selectedOptionHints.set(select, option);
	}
}

/** The last option known to be selected in each select, so most option changes skip a full scan. */
const selectedOptionHints = new WeakMap<HTMLSelectElement, HTMLOptionElement>();

/** Whether `select` still has the selected option it last recorded. */
function hasSelectedOptionHint(select: HTMLSelectElement): boolean {
	const option = selectedOptionHints.get(select);
	return option !== undefined && selectedness(option) && owningSelect(option) === select;
}

/** Keep the user agent's `checked` state, which `:checked` matches, in step with checkedness or selectedness. */
function syncCheckedState(element: HTMLInputElement | HTMLOptionElement): void {
	const checked =
		element instanceof HTMLOptionElement
			? selectedness(element)
			: (element.type === 'checkbox' || element.type === 'radio') && element.checked;
	const { states } = getBuiltInInternals(element);
	if (checked) {
		states.add('checked');
	} else {
		states.delete('checked');
	}
}

/** The select's reset algorithm: every option goes back to its `selected` attribute. */
function resetSelectElement(select: HTMLSelectElement): void {
	for (const option of listOfOptions(select)) {
		optionState(option).dirty = false;
		writeSelectedness(option, option.hasAttributeNS(null, 'selected'));
	}
	resetSelect(select);
	select.ownerDocument.notify([select]);
}

function selectedness(option: HTMLOptionElement): boolean {
	return optionState(option).selectedness;
}

/**
 * The radio buttons in `input`'s group: same name, same form owner, in the same tree.
 * https://html.spec.whatwg.org/multipage/input.html#radio-button-group
 */
function radioGroup(input: HTMLInputElement): HTMLInputElement[] {
	const name = input.getAttributeNS(null, 'name');
	if (!name) {
		return [];
	}
	const root = input.getRootNode();
	if (!(root instanceof Document || root instanceof DocumentFragment || root instanceof Element)) {
		return [];
	}
	return [...root.querySelectorAll('input')].filter(
		(other): other is HTMLInputElement =>
			other instanceof HTMLInputElement &&
			other.type === 'radio' &&
			other.getAttributeNS(null, 'name') === name &&
			other.form === input.form,
	);
}

/** Run after `node` is inserted: each checked radio button in it unchecks the rest of its group, in tree order. */
function radiosInserted(node: Node): void {
	if (node instanceof HTMLInputElement) {
		radioGroupChanged(node);
	}
	if (node instanceof Element || node instanceof DocumentFragment) {
		for (const child of node.childNodes) {
			radiosInserted(child);
		}
	}
}

/** Set an option's selectedness; in a single select, a selected option deselects the rest. */
function setSelectedness(option: HTMLOptionElement, value: boolean): void {
	writeSelectedness(option, value);
	const select = owningSelect(option);
	if (value && select && !select.multiple) {
		for (const other of listOfOptions(select)) {
			if (other !== option) writeSelectedness(other, false);
		}
	}
}

function listOfOptions(select: HTMLSelectElement): HTMLOptionElement[] {
	const options: HTMLOptionElement[] = [];
	for (const child of select.childNodes) {
		if (child instanceof HTMLOptionElement) {
			options.push(child);
		} else if (child instanceof HTMLOptGroupElement) {
			for (const grandchild of child.childNodes) {
				if (grandchild instanceof HTMLOptionElement) options.push(grandchild);
			}
		}
	}
	return options;
}

function owningSelect(option: HTMLOptionElement): HTMLSelectElement | null {
	const parent = option.parentNode;
	if (parent instanceof HTMLSelectElement) return parent;
	if (parent instanceof HTMLOptGroupElement && parent.parentNode instanceof HTMLSelectElement) {
		return parent.parentNode;
	}
	return null;
}

/** The selectedness setting algorithm, which a select runs when asked for a reset. */
function resetSelect(select: HTMLSelectElement): void {
	if (select.multiple) return;
	const options = listOfOptions(select);
	const selected = options.filter((option) => selectedness(option));
	const displaySize = select.size || 1;
	if (selected.length === 0 && displaySize === 1) {
		const first = options.find((option) => !option.disabled);
		if (first) writeSelectedness(first, true);
	} else if (selected.length > 1) {
		for (const option of selected.slice(0, -1)) writeSelectedness(option, false);
	}
}

/** Run after a child is inserted into or removed from `parent`: a select's list of options may have changed. */
function optionsChanged(
	parent: Node,
	{ child, inserted }: { child: Node; inserted: boolean },
): void {
	const select =
		parent instanceof HTMLSelectElement
			? parent
			: parent instanceof HTMLOptGroupElement && parent.parentNode instanceof HTMLSelectElement
				? parent.parentNode
				: null;
	if (!select || !(child instanceof HTMLOptionElement || child instanceof HTMLOptGroupElement)) {
		return;
	}
	if (select.multiple) {
		return;
	}
	const options =
		child instanceof HTMLOptionElement
			? [child]
			: child.childNodes.filter((node) => node instanceof HTMLOptionElement);
	const last = inserted
		? options.findLast((option) => selectedness(option as HTMLOptionElement))
		: undefined;
	if (last) {
		setSelectedness(last as HTMLOptionElement, true);
		return;
	}
	// When unselected options come or go, the selectedness setting algorithm only acts on a
	// drop-down that has no selected option left.
	if ((select.size || 1) === 1 && !hasSelectedOptionHint(select)) {
		resetSelect(select);
	}
}

export class HTMLTextAreaElement extends mixin(HTMLElement, [Disablable, Focusable]) {
	/** The form owner, defined on the prototype below. */
	declare readonly form: HTMLFormElement | null;
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;
	/** The raw value once the dirty value flag is set; until then the child text content is. */
	#value: string | null = null;

	get type(): string {
		return 'textarea';
	}

	get defaultValue(): string {
		return childTextContent(this);
	}

	set defaultValue(value: string) {
		this.textContent = `${value}`;
	}

	// https://html.spec.whatwg.org/multipage/form-elements.html#dom-textarea-value
	get value(): string {
		return normalizeNewlines(this.#value ?? this.defaultValue);
	}

	set value(value: string) {
		const previous = this.value;
		this.#value = value === null ? '' : `${value}`;
		if (this.value !== previous) {
			this.notify([this]);
		}
	}

	get textLength(): number {
		return this.value.length;
	}
}

/** https://infra.spec.whatwg.org/#normalize-newlines */
function normalizeNewlines(value: string): string {
	return value.replace(/\r\n?/g, '\n');
}

export class HTMLFieldSetElement extends mixin(HTMLElement, [Disablable]) {
	/** The form owner, defined on the prototype below. */
	declare readonly form: HTMLFormElement | null;
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;
}

export class HTMLOptionElement extends mixin(HTMLElement, [Disablable]) {
	get value(): string {
		return this.getAttributeNS(null, 'value') ?? this.text;
	}

	set value(value: string) {
		this.setAttributeNS(null, 'value', `${value}`);
	}

	/** The text content with ASCII whitespace stripped and collapsed. */
	get text(): string {
		return (this.textContent ?? '').replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
	}

	set text(value: string) {
		this.textContent = `${value}`;
	}

	get label(): string {
		return this.getAttributeNS(null, 'label') ?? this.text;
	}

	set label(value: string) {
		this.setAttributeNS(null, 'label', `${value}`);
	}

	get defaultSelected(): boolean {
		return this.hasAttributeNS(null, 'selected');
	}

	set defaultSelected(value: boolean) {
		this.toggleAttribute('selected', !!value);
	}

	get selected(): boolean {
		return selectedness(this);
	}

	set selected(value: boolean) {
		setSelectedness(this, !!value);
		optionState(this).dirty = true;
		const select = owningSelect(this);
		if (select) resetSelect(select);
		this.notify([select ?? this]);
	}

	/** The form owner of the option's select. */
	get form(): HTMLFormElement | null {
		return owningSelect(this)?.form ?? null;
	}

	get index(): number {
		const select = owningSelect(this);
		return select ? listOfOptions(select).indexOf(this) : 0;
	}
}

export class HTMLOptGroupElement extends mixin(HTMLElement, [Disablable]) {}

export class HTMLIFrameElement extends mixin(HTMLElement, [Focusable]) {}

export class HTMLDetailsElement extends HTMLElement {}

export class HTMLTemplateElement extends HTMLElement {
	readonly #content = templateContentsOwner(this.ownerDocument).createDocumentFragment();

	/** The template's contents, which belong to a document nobody renders. They are not its children. */
	get content(): DocumentFragment {
		return this.#content;
	}
}

export class HTMLSummaryElement extends HTMLElement {
	override get tabIndex(): number {
		return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? (isMainSummary(this) ? 0 : -1);
	}

	override set tabIndex(value: number) {
		super.tabIndex = value;
	}
}

export class HTMLFormElement extends HTMLElement {
	/** Reflects the `name` attribute, defined on the prototype below. */
	declare name: string;
	#locked = false;

	/**
	 * Fires a cancelable `reset` event, then resets every control the form owns.
	 * https://html.spec.whatwg.org/multipage/forms.html#concept-form-reset
	 */
	reset(): void {
		if (this.#locked) {
			return;
		}
		this.#locked = true;
		try {
			const event = new Event('reset', { bubbles: true, cancelable: true });
			if (!dispatch(this, { event, isTrusted: true })) {
				return;
			}
			for (const control of ownedControls(this)) {
				if (control instanceof HTMLInputElement) {
					resetInput(control);
				} else if (control instanceof HTMLSelectElement) {
					resetSelectElement(control);
				}
			}
		} finally {
			this.#locked = false;
		}
	}
}

/** The resettable controls whose form owner is `form`, in tree order. */
function ownedControls(form: HTMLFormElement): (HTMLInputElement | HTMLSelectElement)[] {
	const controls: (HTMLInputElement | HTMLSelectElement)[] = [];
	const visit = (node: Node): void => {
		for (const child of node.childNodes) {
			if (
				(child instanceof HTMLInputElement || child instanceof HTMLSelectElement) &&
				child.form === form
			) {
				controls.push(child);
			}
			visit(child);
		}
	};
	visit(form.getRootNode());
	return controls;
}

export class HTMLLabelElement extends HTMLElement {
	/** The form owner of the labeled control. */
	get form(): HTMLFormElement | null {
		const control = this.control as { form?: HTMLFormElement | null } | null;
		return control?.form ?? null;
	}

	get control(): HTMLElement | null {
		const id = this.getAttributeNodeNS(null, 'for');
		if (id) {
			if (id.value === '') {
				return null;
			}

			const root = this.getRootNode();
			const nodes = root instanceof Element ? [root] : [...root.childNodes];
			const target = findElement(nodes, (element) => element.id === id.value);

			return target instanceof HTMLElement && isLabelable(target) ? target : null;
		} else {
			return findElement([this], isLabelable) as HTMLElement;
		}
	}

	override focus(): void {
		if (isFocusable(this)) {
			super.focus();
		} else {
			this.control?.focus();
		}
	}
}

export class HTMLUnknownElement extends HTMLElement {}

/** Audio and video elements: nothing plays in a terminal, but frameworks test for the interface. */
export class HTMLMediaElement extends HTMLElement {}

export class HTMLAudioElement extends HTMLMediaElement {}

export class HTMLVideoElement extends HTMLMediaElement {}

/** An element in the SVG namespace. A terminal can't paint SVG, so layout skips it and its text. */
export class SVGElement extends Element {}

const HTML_ELEMENTS = new Map<string, typeof HTMLElement>([
	['html', HTMLHtmlElement],
	['head', HTMLHeadElement],
	['title', HTMLTitleElement],
	['body', HTMLBodyElement],
	['a', HTMLAnchorElement],
	['button', HTMLButtonElement],
	['input', HTMLInputElement],
	['select', HTMLSelectElement],
	['textarea', HTMLTextAreaElement],
	['option', HTMLOptionElement],
	['optgroup', HTMLOptGroupElement],
	['fieldset', HTMLFieldSetElement],
	['iframe', HTMLIFrameElement],
	['details', HTMLDetailsElement],
	['template', HTMLTemplateElement],
	['summary', HTMLSummaryElement],
	['label', HTMLLabelElement],
	['form', HTMLFormElement],
	['span', HTMLSpanElement],
	['div', HTMLDivElement],
	['p', HTMLParagraphElement],
	['audio', HTMLAudioElement],
	['video', HTMLVideoElement],
]);

/**
 * @internal
 * [Creates an element](https://dom.spec.whatwg.org/#concept-create-element) without validating its name.
 * `createElement` and `createElementNS` validate first; the HTML parser calls this directly.
 */
export function createElementUnchecked(
	document: Document,
	name: ElementNamespace & { localName: string },
): Element {
	if (name.namespaceURI === HTML_NS && document instanceof HTMLDocument) {
		const ElementConstructor = HTML_ELEMENTS.get(name.localName) ?? HTMLUnknownElement;
		return new ElementConstructor(document, name.localName, name);
	}
	if (name.namespaceURI === SVG_NS) {
		return new SVGElement(document, name.localName, name);
	}
	return new Element(document, name.localName, name);
}

/** XML */

export class XMLDocument extends Document {}

/** Focus */

const activeElements = new WeakMap<Document, Element>();

function setActiveElement(document: Document, element: Element | null): void {
	const current = activeElements.get(document);
	if (current) {
		getUserAgentStates(current).delete('focus');
		getUserAgentStates(current).delete('focus-visible');
	}
	if (element === null) {
		activeElements.delete(document);
	} else {
		activeElements.set(document, element);
		getUserAgentStates(element).add('focus');
		if (!pointerModality.has(document) || acceptsTextInput(element)) {
			getUserAgentStates(element).add('focus-visible');
		}
	}
}

/** Documents whose last user interaction was with a pointer rather than the keyboard. */
const pointerModality = new WeakSet<Document>();

/**
 * Record how the user last interacted with `document`, which decides whether focus is indicated.
 * Keyboard interaction also indicates the focus already in place.
 * https://html.spec.whatwg.org/multipage/interaction.html#tracking-the-focus-indication
 * https://drafts.csswg.org/selectors-4/#the-focus-visible-pseudo
 */
export function setInputModality(document: Document, modality: 'keyboard' | 'pointer'): void {
	if (modality === 'pointer') {
		pointerModality.add(document);
		return;
	}
	pointerModality.delete(document);
	const current = activeElements.get(document);
	if (current) {
		getUserAgentStates(current).add('focus-visible');
	}
}

/** Whether `element` takes typed text, so focus is indicated however it was focused. */
function acceptsTextInput(element: Element): boolean {
	return (
		(element instanceof HTMLInputElement && element.selectionStart !== null) ||
		element instanceof HTMLTextAreaElement ||
		(element instanceof HTMLElement && isEditable(element))
	);
}

/** Clear `hover` along the hovered chain inside `node`, which is a single path. */
function clearHover(node: Node): void {
	let hovered = node instanceof Element && hasUserAgentState(node, 'hover') ? node : null;
	while (hovered) {
		getUserAgentStates(hovered).delete('hover');
		hovered = [...hovered.children].find((child) => hasUserAgentState(child, 'hover')) ?? null;
	}
}

export function getActiveElement(document: Document): Element | null {
	return activeElements.get(document) ?? null;
}

export function incrementFocus(from: Element, direction: 1 | -1): Element | null {
	const focusOrder = getFocusOrder(from.ownerDocument);
	const start = focusOrder.indexOf(from as HTMLElement);

	if (start >= 0) {
		const index = (start + direction + focusOrder.length) % focusOrder.length;
		return focusOrder[index] ?? null;
	}

	const backward = direction < 0;
	for (const node of traverse(from, { backward })) {
		if (node instanceof HTMLElement && focusOrder.indexOf(node) >= 0) {
			return node;
		}
	}

	return null;
}

export function getFocusOrder(document: Document): HTMLElement[] {
	return document
		.querySelectorAll('*')
		.filter(
			(element): element is HTMLElement => element instanceof HTMLElement && isFocusable(element),
		)
		.map((element) => ({
			element,
			tabIndex: parseTabIndex(element.getAttributeNS(null, 'tabindex')) ?? 0,
		}))
		.filter(({ tabIndex }) => tabIndex >= 0)
		.toSorted((a, b) => {
			if (a.tabIndex === b.tabIndex) {
				return 0;
			}
			if (a.tabIndex === 0) {
				return 1;
			}
			if (b.tabIndex === 0) {
				return -1;
			}
			return a.tabIndex - b.tabIndex;
		})
		.map(({ element }) => element);
}

export function transitionActiveElement(document: Document, to: Element | null): void {
	const current = getActiveElement(document);
	if (to === current) {
		return;
	}

	// Each focus flag change below requests its own render.
	setActiveElement(document, null);

	if (current !== null) {
		dispatch(current, {
			event: new FocusEvent('blur', { relatedTarget: to }),
			isTrusted: true,
		});

		const detected = getActiveElement(document);
		dispatch(current, {
			event: new FocusEvent('focusout', { relatedTarget: detected ? null : to }),
			isTrusted: true,
		});
		if (detected || getActiveElement(document)) {
			return;
		}
	}

	// Blur handlers can also remove or disable the intended target.
	if (to instanceof HTMLElement && !isFocusable(to)) {
		return;
	}
	setActiveElement(document, to);

	if (to !== null) {
		dispatch(to, {
			event: new FocusEvent('focus', { relatedTarget: current }),
			isTrusted: true,
		});
		if (getActiveElement(document) !== to) {
			return;
		}
		dispatch(to, {
			event: new FocusEvent('focusin', { relatedTarget: current }),
			isTrusted: true,
		});
	}
}

function isMainSummary(element: HTMLSummaryElement): boolean {
	const parent = element.parentElement;
	return (
		parent instanceof HTMLDetailsElement &&
		[...parent.children].find((child) => child instanceof HTMLSummaryElement) === element
	);
}

function isEditable(element: HTMLElement | null): boolean {
	for (let node: Element | null = element; node; node = node.parentElement) {
		const value = node.getAttributeNS(null, 'contenteditable');
		if (value === null) continue;
		const state = asciiLowercase(value);
		if (state === 'false') return false;
		if (['', 'true', 'plaintext-only'].includes(state)) return true;
	}
	return false;
}

/** Whether a form control is disabled, itself or by a fieldset. */
export function isActuallyDisabled(element: HTMLElement): boolean {
	if (element instanceof HTMLOptionElement || element instanceof HTMLOptGroupElement) {
		return element.disabled;
	}
	if (
		element instanceof HTMLButtonElement ||
		element instanceof HTMLInputElement ||
		element instanceof HTMLSelectElement ||
		element instanceof HTMLTextAreaElement
	) {
		if (element.disabled) return true;
		for (let node = element.parentNode; node; node = node.parentNode) {
			if (node instanceof HTMLFieldSetElement && node.disabled) {
				const legend = [...node.children].find(
					(child) => child instanceof HTMLElement && child.localName === 'legend',
				);
				if (!legend?.contains(element)) return true;
			}
		}
	}
	return false;
}

export function isFocusable(element: HTMLElement): boolean {
	if (!element.isConnected || isActuallyDisabled(element)) return false;
	for (let node: Node | null = element; node; node = node.parentNode) {
		if (node instanceof HTMLElement && node.inert) return false;
	}
	if (
		element instanceof HTMLInputElement &&
		asciiLowercase(element.getAttributeNS(null, 'type') ?? '') === 'hidden'
	)
		return false;

	if (parseTabIndex(element.getAttributeNS(null, 'tabindex')) !== null) return true;
	const parent = element.parentElement;
	if (isEditable(element) && !isEditable(parent instanceof HTMLElement ? parent : null))
		return true;

	if (element instanceof HTMLAnchorElement) return element.hasAttributeNS(null, 'href');
	if (element instanceof HTMLSummaryElement) return isMainSummary(element);
	return element instanceof Focusable;
}

function isLabelable(element: Element): element is HTMLElement {
	if (element instanceof HTMLElement) {
		if (
			element.localName === 'input' &&
			asciiLowercase(element.getAttributeNS(null, 'type') ?? '') === 'hidden'
		) {
			return false;
		}
		return ['button', 'input', 'meter', 'output', 'progress', 'select', 'textarea'].includes(
			element.localName,
		);
	}
	return false;
}

/** internal helpers **/

function getTextContent(node: Element | DocumentFragment): string {
	const parts: string[] = [];
	const stack = node.childNodes.toReversed();
	while (stack.length > 0) {
		const descendant = stack.pop()!;
		if (descendant instanceof Text) {
			parts.push(descendant.data);
		}
		for (let index = descendant.childNodes.length - 1; index >= 0; index--) {
			stack.push(descendant.childNodes[index]!);
		}
	}
	return parts.join('');
}

function isElement(node: Node | null, name: ElementName): node is Element {
	return (
		node instanceof Element &&
		node.namespaceURI === name.namespaceURI &&
		node.localName === name.localName
	);
}

function childElement(parent: Element, name: ElementName): Element | null {
	for (const child of parent.children) {
		if (isElement(child, name)) {
			return child;
		}
	}
	return null;
}

/** https://dom.spec.whatwg.org/#concept-child-text-content */
function childTextContent(node: Element): string {
	let content = '';
	for (const child of node.childNodes) {
		if (child instanceof Text) {
			content += child.data;
		}
	}
	return content;
}

/** https://infra.spec.whatwg.org/#strip-and-collapse-ascii-whitespace */
export function stripAndCollapseAsciiWhitespace(value: string): string {
	return value.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
}

function setTextContent(node: Element | DocumentFragment, content: string): void {
	replaceAll(node, content === '' ? null : node.ownerDocument.createTextNode(content));
}

/** Replace all children with `node`, queueing one record for the removed and added nodes. */
function replaceAll(parent: Node, node: Node | null): void {
	if (node?.contains(parent)) {
		throw new DOMException(
			'cannot add an ancestor Node to its descendant',
			'HierarchyRequestError',
		);
	}
	const removedNodes = parent.childNodes.slice();
	const addedNodes =
		node instanceof DocumentFragment ? node.childNodes.slice() : node ? [node] : [];
	if (node instanceof DocumentFragment) {
		if (addedNodes.length > 0) {
			queueMutationRecord({ type: 'childList', target: node, removedNodes: addedNodes });
		}
	} else if (node?.parentNode && node.parentNode !== parent) {
		// The node leaves another parent first, with a record there. Leaving `parent` itself is part
		// of this record instead (whatwg/dom#814).
		node.parentNode.removeChild(node);
	}
	withoutMutationRecords(() => {
		while (parent.firstChild) {
			parent.removeChild(parent.firstChild);
		}
		if (node) {
			parent.appendChild(node);
		}
	});
	if (removedNodes.length > 0 || addedNodes.length > 0) {
		queueMutationRecord({ type: 'childList', target: parent, addedNodes, removedNodes });
	}
}

type SelectionDirection = 'none' | 'forward' | 'backward';
type SelectionMode = 'select' | 'start' | 'end' | 'preserve';
type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const textInputTypes = new Set(['text', 'search', 'tel', 'url', 'password']);
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const inputTypes = new Set([
	...textInputTypes,
	'hidden',
	'email',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'number',
	'range',
	'color',
	'checkbox',
	'radio',
	'file',
	'submit',
	'image',
	'reset',
	'button',
]);

// Form controls reflect `name`, and buttons `value`, as accessors on their prototypes.
/** Reflect a content attribute as a string IDL attribute. */
function reflectString(prototype: object, name: string): void {
	Object.defineProperty(prototype, name, {
		configurable: true,
		enumerable: true,
		get(this: Element): string {
			return this.getAttributeNS(null, name) ?? '';
		},
		set(this: Element, value: string) {
			this.setAttributeNS(null, name, `${value}`);
		},
	});
}

for (const control of [
	HTMLButtonElement,
	HTMLFieldSetElement,
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
]) {
	reflectString(control.prototype, 'name');
	Object.defineProperty(control.prototype, 'form', {
		configurable: true,
		enumerable: true,
		get(this: HTMLElement): HTMLFormElement | null {
			return getBuiltInInternals(this).form;
		},
	});
}
reflectString(HTMLFormElement.prototype, 'name');
reflectString(HTMLButtonElement.prototype, 'value');
