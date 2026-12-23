/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for bad arguments. */
// dom.ts imports this module too; Node is only read once a walker runs, after both have loaded.
import { Node } from '../dom.ts';

/** A filter callback, or an object with an `acceptNode` method. */
export type NodeFilterInput = ((node: Node) => number) | { acceptNode(node: Node): number } | null;

/** https://dom.spec.whatwg.org/#interface-nodefilter */
export const NodeFilter = Object.freeze({
	FILTER_ACCEPT: 1,
	FILTER_REJECT: 2,
	FILTER_SKIP: 3,
	SHOW_ALL: 0xffffffff,
	SHOW_ELEMENT: 0x1,
	SHOW_ATTRIBUTE: 0x2,
	SHOW_TEXT: 0x4,
	SHOW_CDATA_SECTION: 0x8,
	SHOW_ENTITY_REFERENCE: 0x10,
	SHOW_ENTITY: 0x20,
	SHOW_PROCESSING_INSTRUCTION: 0x40,
	SHOW_COMMENT: 0x80,
	SHOW_DOCUMENT: 0x100,
	SHOW_DOCUMENT_TYPE: 0x200,
	SHOW_DOCUMENT_FRAGMENT: 0x400,
	SHOW_NOTATION: 0x800,
});

const { FILTER_ACCEPT, FILTER_REJECT, FILTER_SKIP } = NodeFilter;

const active = new WeakSet<TreeWalker>();

/**
 * Walks a subtree, one node at a time, through the nodes `whatToShow` and `filter` accept.
 * https://dom.spec.whatwg.org/#interface-treewalker
 */
export class TreeWalker {
	readonly #root: Node;
	readonly #whatToShow: number;
	readonly #filter: NodeFilterInput;
	#current: Node;

	/** Use `document.createTreeWalker()`. */
	// oxlint-disable-next-line bombshell-dev/max-params -- mirrors createTreeWalker's three positional arguments.
	constructor(root: Node, whatToShow: number, filter: NodeFilterInput) {
		this.#root = root;
		this.#whatToShow = whatToShow >>> 0;
		this.#filter = filter;
		this.#current = root;
	}

	get root(): Node {
		return this.#root;
	}

	get whatToShow(): number {
		return this.#whatToShow;
	}

	get filter(): NodeFilterInput {
		return this.#filter;
	}

	get currentNode(): Node {
		return this.#current;
	}

	set currentNode(node: Node) {
		if (!(node instanceof Node)) {
			throw new TypeError('currentNode must be a node');
		}
		this.#current = node;
	}

	get [Symbol.toStringTag](): string {
		return 'TreeWalker';
	}

	/** https://dom.spec.whatwg.org/#dom-treewalker-parentnode */
	parentNode(): Node | null {
		let node: Node | null = this.#current;
		while (node !== null && node !== this.#root) {
			node = node.parentNode;
			if (node !== null && this.#accept(node) === FILTER_ACCEPT) {
				this.#current = node;
				return node;
			}
		}
		return null;
	}

	firstChild(): Node | null {
		return this.#traverseChildren(true);
	}

	lastChild(): Node | null {
		return this.#traverseChildren(false);
	}

	previousSibling(): Node | null {
		return this.#traverseSiblings(false);
	}

	nextSibling(): Node | null {
		return this.#traverseSiblings(true);
	}

	/** https://dom.spec.whatwg.org/#dom-treewalker-previousnode */
	previousNode(): Node | null {
		let node = this.#current;
		while (node !== this.#root) {
			let sibling = node.previousSibling;
			while (sibling !== null) {
				node = sibling;
				let result = this.#accept(node);
				while (result !== FILTER_REJECT && node.lastChild !== null) {
					node = node.lastChild;
					result = this.#accept(node);
				}
				if (result === FILTER_ACCEPT) {
					this.#current = node;
					return node;
				}
				sibling = node.previousSibling;
			}
			if (node === this.#root || node.parentNode === null) {
				return null;
			}
			node = node.parentNode;
			if (this.#accept(node) === FILTER_ACCEPT) {
				this.#current = node;
				return node;
			}
		}
		return null;
	}

	/** https://dom.spec.whatwg.org/#dom-treewalker-nextnode */
	nextNode(): Node | null {
		let node = this.#current;
		let result: number = FILTER_ACCEPT;
		for (;;) {
			while (result !== FILTER_REJECT && node.firstChild !== null) {
				node = node.firstChild;
				result = this.#accept(node);
				if (result === FILTER_ACCEPT) {
					this.#current = node;
					return node;
				}
			}
			let sibling: Node | null = null;
			let temporary: Node | null = node;
			while (temporary !== null) {
				if (temporary === this.#root) {
					return null;
				}
				sibling = temporary.nextSibling;
				if (sibling !== null) {
					node = sibling;
					break;
				}
				temporary = temporary.parentNode;
			}
			if (temporary === null) {
				return null;
			}
			result = this.#accept(node);
			if (result === FILTER_ACCEPT) {
				this.#current = node;
				return node;
			}
		}
	}

	/** https://dom.spec.whatwg.org/#traverse-children */
	#traverseChildren(first: boolean): Node | null {
		let node = first ? this.#current.firstChild : this.#current.lastChild;
		while (node !== null) {
			const result = this.#accept(node);
			if (result === FILTER_ACCEPT) {
				this.#current = node;
				return node;
			}
			if (result === FILTER_SKIP) {
				const child: Node | null = first ? node.firstChild : node.lastChild;
				if (child !== null) {
					node = child;
					continue;
				}
			}
			while (node !== null) {
				const sibling: Node | null = first ? node.nextSibling : node.previousSibling;
				if (sibling !== null) {
					node = sibling;
					break;
				}
				const parent: Node | null = node.parentNode;
				if (parent === null || parent === this.#root || parent === this.#current) {
					return null;
				}
				node = parent;
			}
		}
		return null;
	}

	/** https://dom.spec.whatwg.org/#traverse-siblings */
	#traverseSiblings(next: boolean): Node | null {
		let node = this.#current;
		if (node === this.#root) {
			return null;
		}
		for (;;) {
			let sibling: Node | null = next ? node.nextSibling : node.previousSibling;
			while (sibling !== null) {
				node = sibling;
				const result = this.#accept(node);
				if (result === FILTER_ACCEPT) {
					this.#current = node;
					return node;
				}
				sibling = next ? node.firstChild : node.lastChild;
				if (result === FILTER_REJECT || sibling === null) {
					sibling = next ? node.nextSibling : node.previousSibling;
				}
			}
			const parent: Node | null = node.parentNode;
			if (parent === null || parent === this.#root) {
				return null;
			}
			node = parent;
			if (this.#accept(node) === FILTER_ACCEPT) {
				return null;
			}
		}
	}

	/** https://dom.spec.whatwg.org/#concept-node-filter */
	#accept(node: Node): number {
		if (active.has(this)) {
			throw new DOMException('The tree walker is already filtering a node', 'InvalidStateError');
		}
		const bit = 1 << (node.nodeType - 1);
		if ((this.#whatToShow & bit) === 0) {
			return FILTER_SKIP;
		}
		const filter = this.#filter;
		if (filter === null) {
			return FILTER_ACCEPT;
		}
		active.add(this);
		try {
			const result = typeof filter === 'function' ? filter(node) : callAcceptNode(filter, node);
			return (Number(result) >>> 0) & 0xffff;
		} finally {
			active.delete(this);
		}
	}
}

function callAcceptNode(filter: object, node: Node): number {
	const acceptNode: unknown = (filter as { acceptNode?: unknown }).acceptNode;
	if (typeof acceptNode !== 'function') {
		throw new TypeError('NodeFilter.acceptNode is not a function');
	}
	return acceptNode.call(filter, node) as number;
}
