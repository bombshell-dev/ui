/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { querySelector, querySelectorAll } from '../../css/style-document.ts';
import {
	CharacterData,
	Document,
	DocumentType,
	Element,
	moveNode,
	Node,
	nodeDocument,
	Text,
} from '../../dom.ts';
import { convertNodesIntoNode, replaceAll } from '../insertion.ts';
import { HTMLCollection } from '../html-collection.ts';
import { type Constructor, createMixin } from './mixin.ts';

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
	moveBefore(node: Node, child: Node | null): void;
}

/** The checks of https://dom.spec.whatwg.org/#concept-node-move, which a move fails without changing anything. */
function assertMovable(parent: Node, { node, child }: { node: Node; child: Node | null }): void {
	const hierarchy = (message: string): never => {
		throw new DOMException(message, 'HierarchyRequestError');
	};
	if (parent.getRootNode() !== node.getRootNode()) {
		hierarchy('moveBefore can only move a node within its own tree');
	}
	for (let current: Node | null = parent; current; current = current.parentNode) {
		if (current === node) hierarchy('cannot move an ancestor into its descendant');
	}
	if (child !== null && child.parentNode !== parent) {
		throw new DOMException('The child is not a child of this node', 'NotFoundError');
	}
	if (!(node instanceof Element) && !(node instanceof CharacterData)) {
		hierarchy('moveBefore can only move elements and character data');
	}
	if (parent instanceof Document) {
		if (node instanceof Text) hierarchy('A document cannot hold text');
		if (node instanceof Element) {
			const children = parent.childNodes;
			const doctypeAfter =
				child !== null &&
				children.slice(children.indexOf(child)).some((n) => n instanceof DocumentType);
			if (
				children.some((n) => n instanceof Element) ||
				child instanceof DocumentType ||
				doctypeAfter
			) {
				hierarchy('A document has only one element, after its doctype');
			}
		}
	}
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
			return querySelector(this, `${selector}`);
		}

		querySelectorAll(selector: string): Element[] {
			if (arguments.length === 0) {
				throw new TypeError('querySelectorAll requires a selector');
			}
			return querySelectorAll(this, `${selector}`);
		}

		append(...nodes: (Node | string)[]): void {
			this.appendChild(convertNodesIntoNode(nodeDocument(this)!, nodes));
		}

		prepend(...nodes: (Node | string)[]): void {
			this.insertBefore(convertNodesIntoNode(nodeDocument(this)!, nodes), this.firstChild);
		}

		replaceChildren(...nodes: (Node | string)[]): void {
			replaceAll(this, convertNodesIntoNode(nodeDocument(this)!, nodes));
		}

		/**
		 * Moves `node` here, before `child`, without removing it: it keeps its state, such as its focus and its CSS
		 * animations and transitions. https://dom.spec.whatwg.org/#dom-parentnode-movebefore
		 */
		moveBefore(node: Node, child: Node | null): void {
			if (arguments.length < 2) {
				throw new TypeError('moveBefore requires a node and a child');
			}
			if (!(node instanceof Node)) {
				throw new TypeError('moveBefore requires a Node');
			}
			if (child !== null && !(child instanceof Node)) {
				throw new TypeError('moveBefore requires a Node or null child');
			}
			const reference = child === node ? node.nextSibling : child;
			assertMovable(this, { node, child: reference });
			moveNode(this, node, reference);
		}
	}
	return ParentNodeMixin;
});
