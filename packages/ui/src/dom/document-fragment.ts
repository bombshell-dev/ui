import { type Document, Node, ParentNode } from '../dom.ts';
import { getTextContent, setTextContent } from './text-content.ts';
import { mixin } from './mixins/mixin.ts';
import { ownerOfNewNode } from './node-owner.ts';

export class DocumentFragment extends mixin(Node, [ParentNode]) {
	declare readonly ownerDocument: Document;

	/** https://dom.spec.whatwg.org/#dom-documentfragment-documentfragment */
	constructor() {
		super(ownerOfNewNode());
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
