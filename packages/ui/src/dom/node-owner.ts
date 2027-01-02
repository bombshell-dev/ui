/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL constructors throw TypeError. */

import { Document } from '../dom.ts';

let pendingOwner: Document | undefined;

/** Runs `create`, whose node constructor takes `owner` as its node document, as a document's factory methods do. */
export function ownedBy<T>(owner: Document, create: () => T): T {
	pendingOwner = owner;
	try {
		return create();
	} finally {
		pendingOwner = undefined;
	}
}

/**
 * The node document of a node being constructed: the factory's document, else, for a script's `new Text()`, the
 * current global object's associated Document. https://dom.spec.whatwg.org/#dom-text-text
 */
export function ownerOfNewNode(): Document {
	const owner = pendingOwner;
	pendingOwner = undefined;
	if (owner) return owner;
	const global = (globalThis as { document?: unknown }).document;
	if (global instanceof Document) return global;
	throw new TypeError('Illegal constructor: there is no current document');
}
