import { ChildNode, type Document, Node } from '../dom.ts';
import { mixin } from './mixins/mixin.ts';
import { queueMutationRecord } from './mutation-observer.ts';
import { dataChanged } from '../css/style-document.ts';
import { ownerOfNewNode } from './node-owner.ts';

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
			dataChanged(this);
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
	/** https://dom.spec.whatwg.org/#dom-text-text */
	constructor(data: unknown = '') {
		super(ownerOfNewNode(), `${data as string}`);
	}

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
	/** https://dom.spec.whatwg.org/#dom-comment-comment */
	constructor(data: unknown = '') {
		super(ownerOfNewNode(), `${data as string}`);
	}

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
