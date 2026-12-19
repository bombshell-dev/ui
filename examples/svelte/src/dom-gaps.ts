import { Text } from '@clack/ui';

// SPIKE: gaps Svelte still hits once `ui.applyShims` provides the window, document and interfaces.
// - Non-delegated events (`onpointerenter`) check `instanceof HTMLMediaElement`.
// - It inserts blocks with ChildNode `before()`/`after()`/`replaceWith()` on anchor text nodes.
(globalThis as { HTMLMediaElement?: unknown }).HTMLMediaElement ??= class HTMLMediaElement {};

type Child = {
	parentNode: { insertBefore(node: unknown, ref: unknown): void } | null;
	nextSibling: unknown;
	ownerDocument: { createTextNode(data: string): unknown };
	remove(): void;
};
// Node.prototype, which @clack/ui does not export.
let proto: object = Text.prototype;
while (!Object.hasOwn(proto, 'firstChild')) {
	proto = Object.getPrototypeOf(proto) as object;
}
const insert = (ref: Child, nodes: unknown[], before: unknown): void => {
	for (const node of nodes) {
		const child = typeof node === 'string' ? ref.ownerDocument.createTextNode(node) : node;
		ref.parentNode?.insertBefore(child, before);
	}
};
Object.assign(proto, {
	before(this: Child, ...nodes: unknown[]) {
		insert(this, nodes, this);
	},
	after(this: Child, ...nodes: unknown[]) {
		insert(this, nodes, this.nextSibling);
	},
	replaceWith(this: Child, ...nodes: unknown[]) {
		insert(this, nodes, this.nextSibling);
		this.remove();
	},
});
