import { type Document, Node, ParentNode } from '../dom.ts';
import { getTextContent, setTextContent } from './text-content.ts';
import { mixin } from './mixins/mixin.ts';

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
