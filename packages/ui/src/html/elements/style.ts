import { type Document, HTMLElement, type Node } from '../../dom.ts';
import { childTextContent } from '../../dom/text-content.ts';
import { registerSteps } from '../../dom/steps.ts';
import { dispatch } from '../../events/event-target.ts';
import { addOwnSheet, CSSStyleSheet, removeOwnSheet } from '../../css/style-sheet.ts';
import { authorSheetsChanged } from '../../css/style-document.ts';

/** Each `style` element's associated CSS style sheet, while it has one. */
const sheets = new WeakMap<HTMLStyleElement, CSSStyleSheet>();

/** https://html.spec.whatwg.org/multipage/semantics.html#the-style-element */
export class HTMLStyleElement extends HTMLElement {
	constructor(...args: ConstructorParameters<typeof HTMLElement>) {
		super(...args);
		own(this.ownerDocument, this);
	}

	/** https://drafts.csswg.org/cssom/#dom-linkstyle-sheet */
	get sheet(): CSSStyleSheet | null {
		return sheets.get(this) ?? null;
	}

	/** Whether the element's sheet is disabled; false, and not kept, while it has none. */
	get disabled(): boolean {
		return sheets.get(this)?.disabled ?? false;
	}

	set disabled(value: boolean) {
		const sheet = sheets.get(this);
		if (sheet) {
			sheet.disabled = value;
		}
	}

	get media(): string {
		return this.getAttributeNS(null, 'media') ?? '';
	}

	set media(value: string) {
		this.setAttributeNS(null, 'media', `${value}`);
	}

	/** @deprecated Obsolete, but still reflected. */
	get type(): string {
		return this.getAttributeNS(null, 'type') ?? '';
	}

	set type(value: string) {
		this.setAttributeNS(null, 'type', `${value}`);
	}
}

/** https://html.spec.whatwg.org/multipage/semantics.html#update-a-style-block */
function updateStyleBlock(element: HTMLStyleElement): void {
	const previous = sheets.get(element);
	if (previous) {
		sheets.delete(element);
		removeOwnSheet(element.ownerDocument, previous);
	}
	if (!element.isConnected) {
		return;
	}
	const type = element.getAttributeNS(null, 'type');
	if (type !== null && type !== '' && type.toLowerCase() !== 'text/css') {
		return;
	}
	const sheet = CSSStyleSheet.ownedBy({
		node: element,
		text: childTextContent(element),
		// The sheet's media list is the element's `media` attribute, not a copy of it.
		media: {
			get: () => element.getAttributeNS(null, 'media') ?? '',
			set: (text) => element.setAttributeNS(null, 'media', text),
		},
		// A sheet's title reads the attribute too, and only in a document tree, which every connected element is here.
		title: () => element.getAttributeNS(null, 'title'),
	});
	sheets.set(element, sheet);
	addOwnSheet(element.ownerDocument, sheet);
	queueLoad(element);
}

/** The elements with a `load` queued, so that the several updates of one script fire one. */
const pendingLoads = new WeakSet<HTMLStyleElement>();

/**
 * A sheet has no critical subresources to fetch, since the engine loads no `@import`, so it has loaded once it is
 * parsed: `load` follows in a task of its own.
 * https://html.spec.whatwg.org/multipage/semantics.html#the-style-element:critical-subresources
 */
function queueLoad(element: HTMLStyleElement): void {
	if (pendingLoads.has(element)) {
		return;
	}
	pendingLoads.add(element);
	setTimeout(() => {
		pendingLoads.delete(element);
		// A sheet removed before the task ran has nothing left to report.
		if (!sheets.has(element)) {
			return;
		}
		dispatch(element, { event: new Event('load'), isTrusted: true });
	}, 0);
}

/**
 * The `style` elements each document owns, connected or not. A connection change searches these rather than the
 * subtree that moved, so that a document without any pays nothing for one, however deep its tree.
 */
const owned = new WeakMap<Document, Set<WeakRef<HTMLStyleElement>>>();
/** Each element's entry in its document's set, and the set, to move it when the element is adopted. */
const entries = new WeakMap<
	HTMLStyleElement,
	{ ref: WeakRef<HTMLStyleElement>; set: Set<unknown> }
>();

function own(document: Document, element: HTMLStyleElement): void {
	const entry = entries.get(element);
	entry?.set.delete(entry.ref);
	const ref = entry?.ref ?? new WeakRef(element);
	let set = owned.get(document);
	if (!set) {
		set = new Set();
		owned.set(document, set);
	}
	set.add(ref);
	entries.set(element, { ref, set });
}

/** Updates every `style` element in `node`'s subtree, which was just connected or disconnected. */
function updateStyleBlocksIn(node: Node): void {
	const set = owned.get(node.ownerDocument!);
	if (!set) {
		return;
	}
	for (const ref of set) {
		const element = ref.deref();
		if (element === undefined) {
			set.delete(ref);
		} else if (node.contains(element)) {
			updateStyleBlock(element);
		}
	}
}

registerSteps({
	inserted(node) {
		updateStyleBlocksIn(node);
	},
	removed(node) {
		updateStyleBlocksIn(node);
	},
	adopted(node, document) {
		if (node instanceof HTMLStyleElement) {
			own(document, node);
		}
	},
	childrenChanged(parent) {
		if (parent instanceof HTMLStyleElement) {
			updateStyleBlock(parent);
		}
	},
	attributeChanged(element, { name }) {
		if (!(element instanceof HTMLStyleElement)) {
			return;
		}
		if (name === 'type') {
			// HTML doesn't list a type change as a reason to update, but browsers update, and WPT expects it.
			updateStyleBlock(element);
		} else if (name === 'media' && sheets.has(element)) {
			// The sheet's media list is the attribute itself, so the cascade reads it again.
			authorSheetsChanged(element.ownerDocument);
		}
	},
});
