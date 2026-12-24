import { type Document, type Element, Node } from '../../dom.ts';
import { attributeChanged } from './attribute-changed.ts';
import { type ElementNamespace, toQualifiedName } from '../namespaces.ts';

export class Attr extends Node {
	declare readonly ownerDocument: Document;

	readonly localName: string;
	readonly namespaceURI: string | null;
	readonly prefix: string | null;
	ownerElement: Element | null = null;
	readonly specified = true;

	#value: string;

	constructor(
		owner: Document,
		localName: string,
		{
			namespaceURI = null,
			prefix = null,
			value = '',
		}: Partial<ElementNamespace> & { value?: string } = {},
	) {
		super(owner);
		this.localName = localName;
		this.namespaceURI = namespaceURI;
		this.prefix = prefix;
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
		return toQualifiedName(this.prefix, this.localName);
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
