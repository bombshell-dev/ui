import { DOMParser, Document, Element, type Document as UIDocument } from '@clack/ui';

// SPIKE: runtime-dom captures the global `document` when it is imported and creates every node
// with it (`doc.createElement`), not with the container's `ownerDocument`. `mount()` reads
// `window.ShadowRoot` and checks `container instanceof SVGElement` (no @clack/ui counterpart) and
// `instanceof Element`; `v-model` checks `getRootNode() instanceof Document`. @clack/ui installs
// no globals, so `installGlobals` points them at a UI's document. Tests import the app before any
// UI exists, so a throwaway document fills in until then and nodes are adopted on insertion.
export function installGlobals(document: UIDocument): void {
	Object.assign(globalThis, { window: { document }, document });
}

Object.assign(globalThis, { SVGElement: class {}, Element, Document });
if (!('document' in globalThis)) {
	installGlobals(new DOMParser().parseFromString('', 'text/html'));
}
