import type { Document, Element, Node } from '../dom.ts';

/** A change to an attribute that has no namespace. */
export interface AttributeChange {
	name: string;
	value: string | null;
	/** Whether the attribute was added or removed, which is all that matters to a boolean attribute. */
	toggled: boolean;
}

/**
 * Work that other specs add to the DOM's algorithms, such as HTML's
 * [insertion steps](https://dom.spec.whatwg.org/#concept-node-insert-ext). An element that needs some registers
 * them next to its class, so that `Node` and `Document` don't need to know about it.
 */
export interface DOMSteps {
	attributeChanged?(element: Element, change: AttributeChange): void;
	/** Runs once for the root of the inserted tree. */
	inserted?(node: Node): void;
	/** Runs once for the root of the removed tree. */
	removed?(node: Node, parent: Node): void;
	/**
	 * The [children changed steps](https://dom.spec.whatwg.org/#concept-node-children-changed-ext): run for a parent
	 * after a child is inserted or removed, or a child's data changes.
	 */
	childrenChanged?(parent: Node): void;
	/** Runs for every cloned node, before its children are cloned. */
	cloned?(node: Node, options: { copy: Node; subtree: boolean }): void;
	/** Runs for every adopted node. */
	adopted?(node: Node, document: Document): void;
}

type StepLists = { [Name in keyof DOMSteps]-?: NonNullable<DOMSteps[Name]>[] };

/** The registered steps by name, in the order they run. Every node passes through these, so each list stays short. */
export const domSteps: StepLists = {
	attributeChanged: [],
	inserted: [],
	removed: [],
	childrenChanged: [],
	cloned: [],
	adopted: [],
};

export function registerSteps(steps: DOMSteps): void {
	for (const name of Object.keys(steps) as (keyof DOMSteps)[]) {
		(domSteps[name] as DOMSteps[typeof name][]).push(steps[name]);
	}
}
