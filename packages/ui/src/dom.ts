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
import { NamedNodeMap } from './named-node-map.ts';
import { HTMLCollection } from './html-collection.ts';
import { StyleDeclaration } from './style.ts';
import { serialize, serializeOuter } from './serialize.ts';
import { createMixin, mixin, type Constructor } from './mixin.ts';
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
import { traverse } from './traverse.ts';

const HTML_NS = 'http://www.w3.org/1999/xhtml';

export abstract class Node extends EventTarget {
	static readonly ELEMENT_NODE = 1;
	static readonly ATTRIBUTE_NODE = 2;
	static readonly TEXT_NODE = 3;
	static readonly PROCESSING_INSTRUCTION_NODE = 7;
	static readonly COMMENT_NODE = 8;
	static readonly DOCUMENT_NODE = 9;
	static readonly DOCUMENT_TYPE_NODE = 10;
	static readonly DOCUMENT_FRAGMENT_NODE = 11;

	readonly ELEMENT_NODE = Node.ELEMENT_NODE;
	readonly ATTRIBUTE_NODE = Node.ATTRIBUTE_NODE;
	readonly TEXT_NODE = Node.TEXT_NODE;
	readonly PROCESSING_INSTRUCTION_NODE = Node.PROCESSING_INSTRUCTION_NODE;
	readonly COMMENT_NODE = Node.COMMENT_NODE;
	readonly DOCUMENT_NODE = Node.DOCUMENT_NODE;
	readonly DOCUMENT_TYPE_NODE = Node.DOCUMENT_TYPE_NODE;
	readonly DOCUMENT_FRAGMENT_NODE = Node.DOCUMENT_FRAGMENT_NODE;

	readonly #childNodes: Node[] = [];
	readonly ownerDocument: Document | null;

	abstract readonly nodeType: number;
	abstract readonly nodeName: string;

	#parentNode: Node | null = null;

	constructor(owner: Document | null) {
		super();
		this.ownerDocument = owner;
	}

	protected notify(): void {
		this.ownerDocument?.notify();
	}

	override addEventListener(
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

	override removeEventListener(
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

	override dispatchEvent(this: EventTarget, event: Event): boolean {
		return dispatchEvent(this, { event, isTrusted: false });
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
		for (const ancestor of lineage(node)) {
			if (ancestor === this) {
				return true;
			}
		}
		return false;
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

	appendChild(node: Node): Node {
		return this.insertBefore(node, null);
	}

	removeChild(node: Node): Node {
		const currentIndex = this.childNodes.indexOf(node);
		if (currentIndex < 0) {
			throw new DOMException(
				`cannot remove ${node.nodeName} from ${this.nodeName}. It is not a child`,
				'NotFoundError',
			);
		}

		this.#childNodes.splice(currentIndex, 1);
		node.#parentNode = null;

		this.notify();
		return node;
	}

	remove(): void {
		this.parentNode?.removeChild(this);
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
			for (const child of node.childNodes.slice()) {
				this.insertBefore(child, anchor);
			}
			return node;
		}

		if (node === anchor) {
			return node;
		}
		if (node.parentNode) {
			if (node.parentNode === this) {
				const currentIndex = this.childNodes.indexOf(node);
				this.#childNodes.splice(currentIndex, 1);
			} else {
				node.parentNode.removeChild(node);
			}
		}
		const anchorIndex = anchor ? this.childNodes.indexOf(anchor) : this.childNodes.length;
		this.#childNodes.splice(anchorIndex, 0, node);

		node.#parentNode = this;
		this.notify();

		return node;
	}
}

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

		const document = new XMLDocument(() => this.#document.notify());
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
		return createHTMLDocument(() => this.#document.notify(), title);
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

export class Document extends Node {
	declare readonly ownerDocument: null;

	readonly implementation: DOMImplementation;
	readonly #forms = new HTMLCollection(() =>
		findElements(
			Array.from(this.childNodes),
			(element) => element.namespaceURI === HTML_NS && element.localName === 'form',
		),
	);

	readonly #notify: () => void;
	#factory: (...params: ConstructorParameters<typeof Element>) => Element;

	constructor(
		notify: () => void,
		factory?: (...params: ConstructorParameters<typeof Element>) => Element,
	) {
		super(null);
		this.#notify = notify;
		this.#factory = factory ?? ((...params) => new Element(...params));
		this.implementation = new DOMImplementation(this);
	}

	override notify(): void {
		this.#notify();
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
		const title = findElement(
			Array.from(this.childNodes),
			(element) => element.namespaceURI === HTML_NS && element.localName === 'title',
		);
		return (title?.textContent ?? '').replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
	}

	querySelector(selector: string): Element | null {
		return querySelector(Array.from(this.childNodes), selector);
	}

	querySelectorAll(selector: string): Element[] {
		if (arguments.length === 0) {
			throw new TypeError('querySelectorAll requires a selector');
		}
		const selectors = `${selector}`;
		return querySelectorAll(Array.from(this.childNodes), selectors);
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
		return this.#createElement(asciiLowercase(localName), { namespaceURI: HTML_NS, prefix: null });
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
		return this.#createElement(localName, { namespaceURI, prefix });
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

	createDocumentFragment(): DocumentFragment {
		return new DocumentFragment(this);
	}

	createComment(data: string): Text {
		return new Comment(this, String(data));
	}

	createProcessingInstruction(target: string, data: string): ProcessingInstruction {
		return new ProcessingInstruction(this, target, data);
	}

	#createElement(localName: string, namespace: ElementNamespace): Element {
		if (namespace.namespaceURI !== HTML_NS) {
			return new Element(this, localName, namespace);
		} else {
			return this.#factory(this, localName, namespace);
		}
	}
}

export class DocumentFragment extends Node {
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

export class DocumentType extends Node {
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
function attributeChanged(attr: Attr, value: string | null): void {
	const element = attr.ownerElement;
	if (element === null || attr.namespaceURI !== null) {
		return;
	}
	switch (attr.localName) {
		case 'style':
			element.style.cssText = value ?? '';
			break;
	}
}

export class Element extends Node {
	declare readonly ownerDocument: Document;

	readonly style: StyleDeclaration;
	readonly localName: string;
	readonly nodeName: string;
	readonly namespaceURI: string | null;
	readonly prefix: string | null;

	readonly #attributes: NamedNodeMap;

	constructor(
		owner: Document,
		localName: string,
		{ namespaceURI = HTML_NS, prefix = null }: Partial<ElementNamespace> = {},
	) {
		super(owner);
		this.style = new StyleDeclaration(() => this.notify());
		this.localName = localName;
		this.namespaceURI = namespaceURI;
		this.prefix = prefix;
		const qualifiedName = prefix === null ? localName : `${prefix}:${localName}`;
		this.nodeName = namespaceURI === HTML_NS ? asciiUppercase(qualifiedName) : qualifiedName;
		this.#attributes = new NamedNodeMap({
			ownerElement: this,
			createAttribute: (name, namespace) => new Attr(this.ownerDocument, name, namespace),
			attributeChanged,
		});
	}

	get nodeType(): number {
		return Node.ELEMENT_NODE;
	}

	get tagName(): string {
		return this.nodeName;
	}

	get innerHTML(): string {
		return serialize(this);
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

	get children(): Element[] {
		return this.childNodes.filter((node) => node instanceof Element);
	}

	get attributes(): NamedNodeMap {
		return this.#attributes;
	}

	override removeChild(node: Node): Node {
		const result = super.removeChild(node);

		// Removing the focused subtree clears focus without dispatching focus events.
		const activeElement = this.ownerDocument.activeElement;
		if (activeElement && findElement([node], (element) => element === activeElement)) {
			setActiveElement(this.ownerDocument, null);
		}

		return result;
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

	getRootNode(): Node {
		for (const node of lineage(this)) {
			if (!node.parentNode) {
				return node;
			}
		}
		return this;
	}

	get id(): string {
		return this.#attributes.getNamedItemNS(null, 'id')?.value ?? '';
	}

	set id(value: string) {
		this.#attributes.setAttributeNS(null, 'id', value);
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

	protected override notify(): void {
		this.ownerElement?.ownerDocument.notify();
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
		if (this.#value !== normal) {
			this.#value = normal;
			attributeChanged(this, normal);
			this.notify();
		}
	}

	override get nodeValue(): string {
		return this.value;
	}

	override get textContent(): string {
		return this.value;
	}
}

export abstract class CharacterData extends Node {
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
			this.#data = normal;
			this.notify();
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

// Node exposes these constants at runtime, but its type declarations omit them.
const Event = globalThis.Event as typeof globalThis.Event & {
	readonly NONE: 0;
	readonly CAPTURING_PHASE: 1;
	readonly AT_TARGET: 2;
	readonly BUBBLING_PHASE: 3;
};

export class FocusEvent extends Event {
	override readonly type: 'focus' | 'focusin' | 'focusout' | 'blur';
	readonly relatedTarget: Element | null;

	constructor(
		type: 'focus' | 'focusin' | 'focusout' | 'blur',
		options: { relatedTarget: Element | null },
	) {
		super(type, {
			bubbles: type === 'focusin' || type === 'focusout',
			cancelable: false,
		});
		this.type = type;
		this.relatedTarget = options.relatedTarget;
	}
}

export interface KeyboardEventInit extends EventOptions {
	key?: string;
	code?: string;
	keyCode?: number;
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
		super(type, options);
		this.key = options.key ?? '';
		this.code = options.code ?? '';
		this.#keyCode = (options.keyCode ?? 0) >>> 0;
		this.location = options.location ?? 0;
		this.repeat = options.repeat ?? false;
		this.isComposing = options.isComposing ?? false;
		this.altKey = options.altKey ?? false;
		this.ctrlKey = options.ctrlKey ?? false;
		this.metaKey = options.metaKey ?? false;
		this.shiftKey = options.shiftKey ?? false;
	}

	get keyCode(): number {
		return this.#keyCode;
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
		super(type, options);
		this.data = options.data == null ? null : `${options.data}`;
		this.inputType = options.inputType === undefined ? '' : `${options.inputType}`;
		this.isComposing = Boolean(options.isComposing);
	}
}

export function nativeKeyCode(event: { key: string; code?: string }): number {
	if (/^[a-z]$/i.test(event.key)) {
		return event.key.toUpperCase().charCodeAt(0);
	}
	if (/^[0-9]$/.test(event.key)) {
		return event.key.charCodeAt(0);
	}
	if (event.code && /^Digit[0-9]$/.test(event.code)) {
		return event.code.charCodeAt(5);
	}
	return fixedKeyCodes.get(event.key) ?? 0;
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
	#elements = new Map<string, typeof HTMLElement>([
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
		['label', HTMLLabelElement],
		['span', HTMLSpanElement],
		['div', HTMLDivElement],
		['iframe', HTMLIFrameElement],
		['details', HTMLDetailsElement],
		['summary', HTMLSummaryElement],
	]);
	constructor(notify: Node['notify']) {
		super(notify, (owner, localName, namespace) => {
			const ElementConstructor = this.#elements.get(localName) ?? HTMLUnknownElement;

			return new ElementConstructor(owner, localName, namespace);
		});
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

export class HTMLElement extends Element {
	#onfocus: EventListener | undefined = undefined;
	#onblur: EventListener | undefined = undefined;

	#dataset = new DOMStringMap(this);

	get dataset(): DOMStringMap {
		return this.#dataset;
	}

	get inert(): boolean {
		return this.hasAttributeNS(null, 'inert');
	}

	set inert(value: boolean) {
		if (value) {
			this.setAttributeNS(null, 'inert', String());
		} else {
			this.removeAttributeNS(null, 'inert');
		}
	}

	get tabIndex(): number {
		const attr = this.getAttributeNodeNS(null, 'tabindex');
		if (!attr) {
			return -1;
		} else {
			const value = Number.parseInt(attr.value, 10);
			if (Number.isNaN(value)) {
				return -1;
			}
			return value === 0 ? 0 : value;
		}
	}

	set tabIndex(value: number) {
		this.setAttributeNS(null, 'tabindex', String(value));
	}

	focus(): void {
		if (!isFocusable(this)) {
			return;
		}
		transitionActiveElement(this.ownerDocument, this);
	}

	blur(): void {
		if (!this.isConnected) {
			return;
		} else if (this === this.ownerDocument.activeElement) {
			transitionActiveElement(this.ownerDocument, null);
		}
	}

	get onfocus(): EventListener | undefined {
		return this.#onfocus;
	}

	set onfocus(listener: EventListener) {
		if (this.#onfocus) {
			this.removeEventListener('focus', this.#onfocus);
		}
		this.#onfocus = listener;
		this.addEventListener('focus', listener);
	}

	get onblur(): EventListener | undefined {
		return this.#onblur;
	}

	set onblur(listener: EventListener) {
		if (this.#onblur) {
			this.removeEventListener('blur', this.#onblur);
		}
		this.#onblur = listener;
		this.addEventListener('blur', listener);
	}
}

export interface Focusable extends HTMLElement {}

export const Focusable = createMixin<Focusable, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base {
			override get tabIndex(): number {
				const attr = this.getAttributeNS(null, 'tabindex');
				return attr !== null && !Number.isNaN(Number.parseInt(attr, 10)) ? super.tabIndex : 0;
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

export class HTMLTitleElement extends HTMLElement {}

export class HTMLBodyElement extends HTMLElement {}

export class HTMLSpanElement extends HTMLElement {}

export class HTMLDivElement extends HTMLElement {}

export class HTMLAnchorElement extends mixin(HTMLElement, [Focusable]) {}

export class HTMLButtonElement extends mixin(HTMLElement, [Disablable, Focusable]) {}

export class HTMLInputElement extends mixin(HTMLElement, [Disablable, Focusable]) {
	#value: string | null = null;
	#selectionStart = 0;
	#selectionEnd = 0;
	#selectionDirection: SelectionDirection = 'none';
	#selectionChangeQueued = false;
	#onselect: EventListener | null = null;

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
			this.notify();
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
			this.notify();
		}
	}

	get onselect(): EventListener | null {
		return this.#onselect;
	}

	set onselect(listener: EventListener | null) {
		if (this.#onselect) {
			this.removeEventListener('select', this.#onselect);
		}
		this.#onselect = listener;
		this.addEventListener('select', listener);
	}

	_replaceText(text: string, { start, end }: { start: number; end: number }): void {
		const value = this.value;
		this.#value = this.#sanitizeValue(value.slice(0, start) + text + value.slice(end));
		this.#setSelectionRange(start + text.length, start + text.length, 'none', false);
		this.notify();
	}

	_moveCaret(key: ArrowKey, extend = false): void {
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
		this.notify();
		if (fireSelect) {
			setTimeout(() => {
				dispatchEvent(this, { event: new Event('select', { bubbles: true }), isTrusted: true });
			}, 0);
		}
		if (!this.#selectionChangeQueued) {
			this.#selectionChangeQueued = true;
			setTimeout(() => {
				this.#selectionChangeQueued = false;
				dispatchEvent(this, {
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
		!dispatchEvent(target, {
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
	target._replaceText(init.data ?? '', { start, end });
	dispatchEvent(target, { event: new InputEvent('input', init), isTrusted: true });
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
			target._moveCaret(event.key, event.shiftKey);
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

export class HTMLSelectElement extends mixin(HTMLElement, [Disablable, Focusable]) {}

export class HTMLTextAreaElement extends mixin(HTMLElement, [Disablable, Focusable]) {}

export class HTMLFieldSetElement extends mixin(HTMLElement, [Disablable]) {}

export class HTMLOptionElement extends mixin(HTMLElement, [Disablable]) {}

export class HTMLOptGroupElement extends mixin(HTMLElement, [Disablable]) {}

export class HTMLLabelElement extends HTMLElement {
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
		const tabindex = this.getAttributeNodeNS(null, 'tabindex');

		if (tabindex && !isNaN(Number.parseInt(tabindex.value, 10))) {
			super.focus();
		} else {
			this.control?.focus();
		}
	}
}

export class HTMLIFrameElement extends mixin(HTMLElement, [Focusable]) {}

export class HTMLDetailsElement extends HTMLElement {}

export class HTMLSummaryElement extends HTMLElement {}

export class HTMLUnknownElement extends HTMLElement {}

/** XML */

export class XMLDocument extends Document {}

const eventHosts = new WeakMap<Document, EventTarget>();

/** Focus */

const focii = new WeakMap<Document, Element>();

function setActiveElement(document: Document, element: Element | null): void {
	if (element === null) {
		focii.delete(document);
	} else {
		focii.set(document, element);
	}
}

export function getActiveElement(document: Document): Element | null {
	return focii.get(document) ?? null;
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
		.map((element) => {
			const value = Number.parseInt(element.getAttribute('tabindex') ?? '', 10);
			return {
				element,
				tabIndex: Number.isNaN(value) ? 0 : value,
			};
		})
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

	setActiveElement(document, null);

	if (current !== null) {
		dispatchEvent(current, {
			event: new FocusEvent('blur', {
				relatedTarget: to,
			}),
			isTrusted: true,
		});

		const detected = getActiveElement(document);

		dispatchEvent(current, {
			event: new FocusEvent('focusout', {
				relatedTarget: detected ? null : to,
			}),
			isTrusted: true,
		});

		if (detected || getActiveElement(document)) {
			return;
		}
	}

	setActiveElement(document, to);

	if (to !== null) {
		dispatchEvent(to, {
			event: new FocusEvent('focus', {
				relatedTarget: current,
			}),
			isTrusted: true,
		});

		if (getActiveElement(document) !== to) {
			return;
		}

		dispatchEvent(to, {
			event: new FocusEvent('focusin', {
				relatedTarget: current,
			}),
			isTrusted: true,
		});
	}
}

export function isFocusable(element: HTMLElement): boolean {
	if (!element.isConnected) {
		return false;
	}

	for (const node of lineage(element)) {
		if (node instanceof HTMLElement && node.inert) {
			return false;
		}
		if (node instanceof Disablable && node.disabled) {
			return false;
		}
	}

	const hasTabIndex = (target: HTMLElement): boolean => {
		const attr = target.getAttributeNode('tabindex');
		return !!attr && !isNaN(Number(attr.value));
	};

	switch (element.localName) {
		case 'a':
			return !!element.getAttributeNodeNS(null, 'href') || hasTabIndex(element);
		case 'input':
			return element.getAttributeNS(null, 'type') !== 'hidden';
		case 'summary':
			return (
				hasTabIndex(element) ||
				(element.parentElement instanceof HTMLDetailsElement &&
					element.parentElement.children[0] === element)
			);
		default: {
			const editable = element.getAttribute('contenteditable');
			return (
				(editable && ['true', '', 'plaintext-only'].includes(editable)) ||
				hasTabIndex(element) ||
				element.tabIndex === 0
			);
		}
	}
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

/** Connect a host window to the document's event path and listener machinery. */
export function connectWindow(document: Document, window: EventTarget): void {
	Object.assign(window, {
		addEventListener: Node.prototype.addEventListener.bind(window),
		removeEventListener: Node.prototype.removeEventListener.bind(window),
		dispatchEvent: Node.prototype.dispatchEvent.bind(window),
	});
	eventHosts.set(document, window);
}

export function dispatchEvent(
	node: EventTarget,
	{ event, isTrusted, target = node }: { event: Event; isTrusted: boolean; target?: EventTarget },
): boolean {
	const path: EventTarget[] = node instanceof Node ? [...lineage(node)] : [node];
	const root = path.at(-1);
	const host = root instanceof Document ? eventHosts.get(root) : undefined;
	if (host && event.type !== 'load') path.push(host);
	return dispatch(node, { event, isTrusted, target, path });
}

function* lineage(node: Node): Iterable<Node> {
	for (let current: Node | null = node; current; current = current.parentNode) {
		yield current;
	}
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

function setTextContent(node: Element | DocumentFragment, content: string): void {
	while (node.firstChild) {
		node.removeChild(node.firstChild);
	}
	if (content !== '') {
		node.appendChild(node.ownerDocument.createTextNode(content));
	}
}
const fixedKeyCodes = new Map<string, number>([
	['Backspace', 8],
	['Tab', 9],
	['Enter', 13],
	['Shift', 16],
	['Control', 17],
	['Alt', 18],
	['CapsLock', 20],
	['Escape', 27],
	[' ', 32],
	['PageUp', 33],
	['PageDown', 34],
	['End', 35],
	['Home', 36],
	['ArrowLeft', 37],
	['ArrowUp', 38],
	['ArrowRight', 39],
	['ArrowDown', 40],
	['Delete', 46],
]);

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
