/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { asciiUppercase } from './ascii.ts';
import { matches } from '../css/style-document.ts';
import { DOMTokenList } from './attributes/dom-token-list.ts';
import {
	Attr,
	ChildNode,
	type Document,
	HTMLDocument,
	HTMLTemplateElement,
	Node,
	ParentNode,
} from '../dom.ts';
import { attributeChanged, updateStyleAttribute } from './attributes/attribute-changed.ts';
import { replaceAll } from './insertion.ts';
import { getTextContent, setTextContent } from './text-content.ts';
import { mixin } from './mixins/mixin.ts';
import { ARIAMixin } from '../accessibility/aria-mixin.ts';
import { exposeAttributes, NamedNodeMap } from './attributes/named-node-map.ts';
import { type ElementNamespace, HTML_NS, toQualifiedName } from './namespaces.ts';
import { parseFragment } from '../parsing/parse.ts';
import { serialize, serializeOuter } from '../parsing/serialize.ts';
import { StyleDeclaration } from '../css/style.ts';

/** Reads an element's attributes without exposing them the way `Element.attributes` does. */
export let attributesOf: (element: Element) => NamedNodeMap;

export class Element extends mixin(Node, [ParentNode, ChildNode, ARIAMixin]) {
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
		this.style = new StyleDeclaration((cssText) => updateStyleAttribute(this, cssText));
		this.localName = localName;
		this.namespaceURI = namespaceURI;
		this.prefix = prefix;
		this.#qualifiedName = toQualifiedName(prefix, localName);
		this.#htmlName = namespaceURI === HTML_NS ? asciiUppercase(this.#qualifiedName) : null;
		this.#attributes = new NamedNodeMap({
			ownerElement: this,
			createAttribute: (name, init) => new Attr(this.ownerDocument, name, init),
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
		return matches(this, `${selector}`);
	}

	/** https://dom.spec.whatwg.org/#dom-element-insertadjacentelement */
	insertAdjacentElement(where: string, element: Element): Element | null {
		if (!(element instanceof Element)) {
			throw new TypeError('insertAdjacentElement requires an Element');
		}
		return insertAdjacent(this, { where: `${where}`, node: element }) as Element | null;
	}

	/** https://dom.spec.whatwg.org/#dom-element-insertadjacenttext */
	insertAdjacentText(where: string, data: string): void {
		insertAdjacent(this, { where: `${where}`, node: this.ownerDocument.createTextNode(`${data}`) });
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

/** https://dom.spec.whatwg.org/#insert-adjacent */
function insertAdjacent(
	element: Element,
	{ where, node }: { where: string; node: Node },
): Node | null {
	switch (where.toLowerCase()) {
		case 'beforebegin':
			return element.parentNode ? element.parentNode.insertBefore(node, element) : null;
		case 'afterbegin':
			return element.insertBefore(node, element.firstChild);
		case 'beforeend':
			return element.insertBefore(node, null);
		case 'afterend':
			return element.parentNode ? element.parentNode.insertBefore(node, element.nextSibling) : null;
		default:
			throw new DOMException(`${where} is not a position to insert at`, 'SyntaxError');
	}
}
