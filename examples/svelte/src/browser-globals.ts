import { DOMParser, Element, Text } from '@clack/ui';

// SPIKE: Svelte's client runtime runs `init_operations()` on import. It captures the global
// `window` and `document`, and reads `Node.prototype`, `Element.prototype` and `Text.prototype`
// for the `firstChild`/`nextSibling` getters it traverses with. Non-delegated
// events (`onpointerenter`) check `instanceof HTMLMediaElement`. @clack/ui installs no globals and
// does not export `Node`, so this stands in for them with a throwaway document.
const document = new DOMParser().parseFromString('', 'text/html');
let Node: object = Element;
while (!Object.hasOwn((Node as { prototype: object }).prototype, 'firstChild')) {
	Node = Object.getPrototypeOf(Node);
}
Object.assign(globalThis, { window: { document }, document, Node, Element, Text, HTMLMediaElement: class {} });

// SPIKE: Svelte inserts blocks with ChildNode `before()`/`after()`/`replaceWith()` on its anchor
// text nodes; @clack/ui nodes do not implement ChildNode yet.
type Child = { parentNode: { insertBefore(node: unknown, ref: unknown): void } | null };
const nodeProto = (Node as { prototype: Child & { nextSibling: unknown } }).prototype;
const insert = (ref: Child, nodes: unknown[], before: unknown): void => {
	for (const node of nodes) {
		ref.parentNode?.insertBefore(typeof node === 'string' ? document.createTextNode(node) : node, before);
	}
};
Object.assign(nodeProto, {
	before(this: Child, ...nodes: unknown[]) {
		insert(this, nodes, this);
	},
	after(this: Child & { nextSibling: unknown }, ...nodes: unknown[]) {
		insert(this, nodes, this.nextSibling);
	},
	replaceWith(this: Child & { nextSibling: unknown; remove(): void }, ...nodes: unknown[]) {
		insert(this, nodes, this.nextSibling);
		this.remove();
	},
});
