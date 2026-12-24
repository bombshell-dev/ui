import { ChildNode, type Document, Node } from '../dom.ts';
import { mixin } from './mixins/mixin.ts';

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
