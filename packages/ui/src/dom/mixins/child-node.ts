import type { Node } from '../../dom.ts';
import { convertNodesIntoNode } from '../insertion.ts';
import { type Constructor, createMixin } from './mixin.ts';

export interface ChildNode extends Node {
	before(...nodes: (Node | string)[]): void;
	after(...nodes: (Node | string)[]): void;
	replaceWith(...nodes: (Node | string)[]): void;
}

/** The first sibling after `node` that isn't itself being inserted. */
function viableNextSibling(node: Node, nodes: (Node | string)[]): Node | null {
	let next = node.nextSibling;
	while (next && nodes.includes(next)) next = next.nextSibling;
	return next;
}

/** DocumentType, Element and CharacterData: nodes that sit in a parent's children. */
export const ChildNode = createMixin<ChildNode, Constructor<Node>>((Base) => {
	abstract class ChildNodeMixin extends Base {
		before(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			let previous = this.previousSibling;
			while (previous && nodes.includes(previous)) previous = previous.previousSibling;
			const node = convertNodesIntoNode(this.ownerDocument!, nodes);
			parent.insertBefore(node, previous ? previous.nextSibling : parent.firstChild);
		}

		after(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			const next = viableNextSibling(this, nodes);
			parent.insertBefore(convertNodesIntoNode(this.ownerDocument!, nodes), next);
		}

		replaceWith(...nodes: (Node | string)[]): void {
			const parent = this.parentNode;
			if (!parent) return;
			const next = viableNextSibling(this, nodes);
			const node = convertNodesIntoNode(this.ownerDocument!, nodes);
			if (this.parentNode === parent) {
				parent.replaceChild(node, this);
			} else {
				parent.insertBefore(node, next);
			}
		}
	}
	return ChildNodeMixin;
});
