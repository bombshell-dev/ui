/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { Attr, attributesOf, Document, DocumentFragment, Element } from '../dom.ts';
import { assertNotAncestor } from './insertion.ts';
import { domSteps } from './steps.ts';
import {
	addEventListener,
	dispatch,
	type ListenerCallback,
	type ListenerOptions,
	removeEventListener,
} from '../events/event-target.ts';
import { queueMutationRecord, withoutMutationRecords } from './mutation-observer.ts';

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
			if (attr2.ownerElement && attr1?.ownerElement === attr2.ownerElement) {
				const attributes = [...attributesOf(attr2.ownerElement)];
				const direction =
					attributes.indexOf(attr1) < attributes.indexOf(attr2)
						? Node.DOCUMENT_POSITION_PRECEDING
						: Node.DOCUMENT_POSITION_FOLLOWING;
				return Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC | direction;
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
		return this.#childNodes.at(-1) ?? null;
	}

	get previousSibling(): Node | null {
		return this.#sibling(-1);
	}

	get nextSibling(): Node | null {
		return this.#sibling(1);
	}

	#sibling(offset: 1 | -1): Node | null {
		const siblings = this.#parentNode?.childNodes;
		return siblings?.[siblings.indexOf(this) + offset] ?? null;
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
		return this.getRootNode() instanceof Document;
	}

	getRootNode(): Node {
		// oxlint-disable-next-line typescript/no-this-alias -- This cursor walks the node's ancestry.
		let root: Node = this;
		while (root.parentNode) {
			root = root.parentNode;
		}
		return root;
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

		for (const removed of domSteps.removed) {
			removed(node, this);
		}
		for (const childrenChanged of domSteps.childrenChanged) {
			childrenChanged(this);
		}

		this.notify([this]);
		return node;
	}

	remove(): void {
		this.parentNode?.removeChild(this);
	}

	/** https://dom.spec.whatwg.org/#concept-node-replace */
	replaceChild(node: Node, child: Node): Node {
		// Validate before anything moves, so a failed replace leaves `child` in place.
		assertNotAncestor(node, this);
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
		assertNotAncestor(node, this);

		if (anchor && anchor.parentNode !== this) {
			throw new DOMException('Anchor is not a child of this node', 'NotFoundError');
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
		const document = nodeDocument(this);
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
		for (const inserted of domSteps.inserted) {
			inserted(node);
		}
		for (const childrenChanged of domSteps.childrenChanged) {
			childrenChanged(this);
		}

		return node;
	}
}

Object.setPrototypeOf(Node, EventTarget);
Object.setPrototypeOf(Node.prototype, EventTarget.prototype);

/** Gives an event target that is not a node, such as a window, the listeners and dispatch nodes use. */
export function inheritNodeEventTarget(prototype: EventTarget): void {
	for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
		Object.defineProperty(prototype, name, Object.getOwnPropertyDescriptor(Node.prototype, name)!);
	}
}

/** The document a node belongs to, which for a document is itself: https://dom.spec.whatwg.org/#concept-node-document */
export function nodeDocument(node: Node): Document | null {
	return node instanceof Document ? node : node.ownerDocument;
}
