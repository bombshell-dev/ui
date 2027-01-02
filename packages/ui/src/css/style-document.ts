/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */

import {
	type AnimationEventRecord,
	type ComputedStyle,
	type ComputedStyleOptions,
	type PseudoStyleOptions,
	Dirty,
	SelectorError,
	State,
	StyleDocument,
	type Environment,
	type StyleSheet,
} from '@bomb.sh/css';
import {
	attributesOf,
	type CharacterData,
	Comment,
	Document,
	DocumentFragment,
	DocumentType,
	Element,
	getActiveElement,
	HTMLDocument,
	type Node,
	ProcessingInstruction,
} from '../dom.ts';
import { hasUserAgentState } from '../dom/element-state.ts';
import { inclusiveDescendants } from '../dom/traverse.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { registerSteps } from '../dom/steps.ts';
import { opaqueFills, stylesheet } from './user-agent.css.ts';

/** Where a node sits in a document's copy: the copy, and the node's id in its store. */
interface Entry {
	mirror: Mirror;
	id: number;
}

/** Every copied node's entry. A node is in at most one copy, its document's. */
const entries = new WeakMap<Node, Entry>();

/**
 * Each text control's value once it's dirty, by control: what the user typed or a script set, in place of its
 * default value. A control's copy takes it, so `:placeholder-shown` follows the current value.
 */
const controlValues = new WeakMap<Element, string>();

/** The user agent's accent, which `accent-color: auto` and `AccentColor` resolve to. */
export const UA_ACCENT = '-ansi-cyan';
/** Text drawn on the user agent's accent, which `AccentColorText` resolves to. */
export const UA_ACCENT_TEXT = '-ansi-black';

/** Releases the store ids of a detached subtree once the page drops its root. */
const released = new FinalizationRegistry<{ mirror: WeakRef<Mirror>; id: number }>(
	({ mirror, id }) => {
		mirror.deref()?.release(id);
	},
);

/**
 * A document's copy of its tree in `@bomb.sh/css`, which answers its selectors and computes its styles. It is
 * made the first time a selector runs or a style is read, then every change to the tree, its attributes, inline
 * styles, text, and element state is written to it as it happens.
 *
 * A tree is copied whole, from its root, the first time one of its nodes is queried. After that, a node inserted
 * under a copied parent is copied with it, so every child of a copied node is copied too.
 */
class Mirror {
	/**
	 * css resolves `font-weight` into each element's own style, as it always does `accent-color`, so a read
	 * with `inherit: false` holds them and costs nothing per ancestor. tty inherits `color` and `cursor`
	 * itself, so those stay out. The UA accent is the terminal's cyan, so css can mix it and it keeps the
	 * terminal's theme.
	 */
	readonly style: StyleDocument;
	/** The opaque control fills, emptied while the terminal can blend translucent ones. */
	readonly opaqueFills: StyleSheet;
	/** Each store id's node. Weak, so a node the page drops can be collected and its id released. */
	readonly #nodes: WeakRef<Node>[] = [];
	/** Fragments have no store node of their own, so each one is a template's contents. Their hosts, by fragment id. */
	readonly #fragmentHosts = new Map<number, number>();
	/** Animation and transition events css has reported but the page hasn't been sent, with their elements. */
	#animationEvents: AnimationEventOf[] = [];

	constructor(document: Document) {
		const colors = terminalColors.get(document);
		this.style = new StyleDocument({
			environment: {
				inherited: ['font-weight'],
				systemColors: colors?.systemColors ?? systemColorsOf({}),
			},
		});
		this.style.tree.setXml(!(document instanceof HTMLDocument));
		this.style.addStyleSheet(stylesheet, { origin: 'user-agent' });
		this.opaqueFills = this.style.addStyleSheet(colors?.translucent ? '' : opaqueFills, {
			origin: 'user-agent',
		});
		this.#remember(document, 0);
		this.#append([0, document], focusPathOf(document));
	}

	/** The store id of `node`, copying its whole tree first if it has none. */
	idOf(node: Node): number {
		const known = entries.get(node);
		if (known !== undefined) {
			return known.id;
		}
		const root = node.getRootNode();
		if (!entries.has(root)) {
			this.#copy(root);
		}
		// A child of a text or comment node has no place in the store, so it is copied on its own.
		return entries.get(node)?.id ?? this.#copy(node);
	}

	nodeOf(id: number): Element {
		return this.#nodes[id]?.deref() as Element;
	}

	inserted(node: Node, parentId: number): void {
		const anchor = node.nextSibling;
		const id = entries.get(node)?.id ?? this.#copy(node);
		released.unregister(node);
		this.style.tree.insert(parentId, id, anchor ? entries.get(anchor)!.id : null);
	}

	/** Moves `node`, which is already copied, as `moveBefore()` does: it keeps its animations and transitions. */
	moved(node: Node, { id, parentId }: { id: number; parentId: number }): void {
		const anchor = node.nextSibling;
		this.style.tree.move(parentId, id, anchor ? entries.get(anchor)!.id : null);
	}

	removed(node: Node, id: number): void {
		this.style.tree.remove(id);
		released.register(node, { mirror: new WeakRef(this), id }, node);
	}

	/** Releases `node`'s subtree, which was removed and now belongs to another document. */
	forget(node: Node, id: number): void {
		released.unregister(node);
		this.release(id);
		for (const descendant of inclusiveDescendants(node)) {
			entries.delete(descendant);
		}
	}

	release(id: number): void {
		// css drops a released element's events, and may give its id to another, so they are taken first.
		this.#collectAnimationEvents();
		this.style.tree.release(this.#fragmentHosts.get(id) ?? id);
		this.#fragmentHosts.delete(id);
	}

	/** The animation and transition events since the last call, in the order css fired them. */
	takeAnimationEvents(): AnimationEventOf[] {
		this.#collectAnimationEvents();
		const events = this.#animationEvents;
		this.#animationEvents = [];
		return events;
	}

	#collectAnimationEvents(): void {
		for (const record of this.style.takeAnimationEvents()) {
			// An element the page let go of can't be listened to.
			const element = this.#nodes[record.element]?.deref();
			if (element instanceof Element) {
				this.#animationEvents.push({ element, record });
			}
		}
	}

	/** Copies `node` and its subtree into the store, detached. Iterative, since trees can be deeper than the stack. */
	#copy(node: Node): number {
		const focusPath = focusPathOf(node);
		const id = this.#create(node, focusPath);
		if (node.parentNode === null) {
			released.register(node, { mirror: new WeakRef(this), id }, node);
		}
		this.#append([id, node], focusPath);
		return id;
	}

	/** Copies the children of `parent`, whose store id is `id`, and their subtrees. */
	#append([id, parent]: [number, Node], focusPath: ReadonlySet<Node>): void {
		const pending: [number, Node][] = [[id, parent]];
		for (let next = pending.pop(); next; next = pending.pop()) {
			const [parentId, current] = next;
			if (!holdsChildren(current)) {
				continue;
			}
			for (const child of current.childNodes) {
				// A child copied while detached is in place now, so its root no longer releases it.
				released.unregister(child);
				let childId = entries.get(child)?.id;
				if (childId === undefined) {
					childId = this.#create(child, focusPath);
					pending.push([childId, child]);
				}
				this.style.tree.insert(parentId, childId, null);
			}
		}
	}

	/** Creates `node` in the store, without its children. */
	#create(node: Node, focusPath: ReadonlySet<Node>): number {
		const tree = this.style.tree;
		let id: number;
		if (node instanceof Element) {
			const attributes = [];
			for (const attribute of attributesOf(node)) {
				if (attribute.namespaceURI === null) {
					attributes.push({ ...ATTRIBUTE, localName: attribute.localName, value: attribute.value });
				}
			}
			id = tree.createElement(node.localName, node.namespaceURI, attributes);
			tree.setState(id, stateOf(node, focusPath.has(node)));
			const value = controlValues.get(node);
			if (value !== undefined) {
				tree.setValue(id, value);
			}
		} else if (node instanceof DocumentFragment) {
			const host = tree.createElement('template', HTML_NS, []);
			id = tree.templateContents(host);
			this.#fragmentHosts.set(id, host);
		} else if (node instanceof DocumentType) {
			id = tree.createDoctype(node.name, node.publicId, node.systemId);
		} else if (node instanceof ProcessingInstruction) {
			id = tree.createProcessingInstruction(node.target, node.data);
		} else if (node instanceof Comment) {
			id = tree.createComment(node.data);
		} else {
			id = tree.createText((node as CharacterData).data);
		}
		this.#remember(node, id);
		return id;
	}

	#remember(node: Node, id: number): void {
		entries.set(node, { mirror: this, id });
		this.#nodes[id] = new WeakRef(node);
	}
}

/** An animation or transition event css reported, with the element it is for. */
export interface AnimationEventOf {
	readonly element: Element;
	readonly record: AnimationEventRecord;
}

/** css reads only attributes without a namespace, as css-select did. */
const ATTRIBUTE = { namespace: null, prefix: null } as const;

/** The focused element of `node`'s document and its ancestors, which match :focus-within. */
function focusPathOf(node: Node): Set<Node> {
	const document = node instanceof Document ? node : node.ownerDocument!;
	const path = new Set<Node>();
	for (
		let current: Node | null = getActiveElement(document);
		current;
		current = current.parentNode
	) {
		path.add(current);
	}
	return path;
}

/** Only these node types have children in the store. */
function holdsChildren(node: Node): boolean {
	return node instanceof Element || node instanceof Document || node instanceof DocumentFragment;
}

/** Checkedness and selectedness come from the user agent's `checked` state, not the `checked` or `selected` attribute. */
function hasCheckedness(element: Element): boolean {
	return (
		element.namespaceURI === HTML_NS &&
		(element.localName === 'input' || element.localName === 'option')
	);
}

function stateOf(element: Element, focusWithin: boolean): number {
	let state = 0;
	if (hasUserAgentState(element, 'hover')) {
		state |= State.Hover;
	}
	if (hasUserAgentState(element, 'active')) {
		state |= State.Active;
	}
	if (hasUserAgentState(element, 'focus')) {
		state |= State.Focus;
	}
	if (hasUserAgentState(element, 'focus-visible')) {
		state |= State.FocusVisible;
	}
	if (focusWithin) {
		state |= State.FocusWithin;
	}
	if (hasCheckedness(element)) {
		state |= State.CheckedSet;
		if (hasUserAgentState(element, 'checked')) {
			state |= State.Checked;
		}
		if (hasUserAgentState(element, 'indeterminate')) {
			state |= State.Indeterminate;
		}
	}
	return state;
}

const mirrors = new WeakMap<Document, Mirror>();

function mirrorOf(node: Node): Mirror {
	const document = node instanceof Document ? node : node.ownerDocument!;
	let copy = mirrors.get(document);
	if (!copy) {
		copy = new Mirror(document);
		mirrors.set(document, copy);
	}
	return copy;
}

registerSteps({
	inserted(node) {
		const parent = entries.get(node.parentNode!);
		if (parent && holdsChildren(node.parentNode!)) {
			parent.mirror.inserted(node, parent.id);
		}
	},
	removed(node, parent) {
		const entry = entries.get(node);
		if (entry === undefined) {
			return;
		}
		// The removed tree's old ancestors stop matching `:focus-within` once the focused element leaves with it.
		const lostFocus =
			node instanceof Element && entry.mirror.style.matches(entry.id, ':focus-within');
		entry.mirror.removed(node, entry.id);
		if (lostFocus) {
			for (
				let ancestor: Node | null = parent;
				ancestor instanceof Element;
				ancestor = ancestor.parentNode
			) {
				stateChanged(ancestor);
			}
		}
	},
	moved(node, oldParent) {
		const parent = entries.get(node.parentNode!);
		const entry = entries.get(node);
		if (!parent || !holdsChildren(node.parentNode!)) {
			// Its new parent has no copy to move it into, so its copy goes, as a removal's does.
			if (entry) {
				entry.mirror.removed(node, entry.id);
			}
		} else if (entry) {
			parent.mirror.moved(node, { id: entry.id, parentId: parent.id });
		} else {
			parent.mirror.inserted(node, parent.id);
		}
		// The focused element keeps its focus, but `:focus-within` leaves its old ancestors for its new ones.
		const active = getActiveElement(node.ownerDocument!);
		if (active && node.contains(active)) {
			for (const from of [oldParent, node.parentNode]) {
				for (
					let ancestor: Node | null = from;
					ancestor instanceof Element;
					ancestor = ancestor.parentNode
				) {
					stateChanged(ancestor);
				}
			}
		}
	},
	// The node was removed from its old document first, so its old copy only has to let it go.
	adopted(node, document) {
		const entry = entries.get(node);
		if (entry && mirrors.get(document) !== entry.mirror) {
			entry.mirror.forget(node, entry.id);
		}
	},
	attributeChanged(element, { name, value }) {
		const entry = entries.get(element);
		if (entry === undefined) {
			return;
		}
		if (value === null) {
			entry.mirror.style.tree.removeAttribute(entry.id, { localName: name, namespace: null });
		} else {
			entry.mirror.style.tree.setAttribute(entry.id, { ...ATTRIBUTE, localName: name, value });
		}
	},
});

/** Writes a text, comment or processing instruction node's new data to its copy. */
export function dataChanged(node: CharacterData): void {
	const entry = entries.get(node);
	entry?.mirror.style.tree.setData(entry.id, node.data);
}

/**
 * `element`'s computed style, as `getComputedStyle` would give it. With `pseudo`, the style of that pseudo-element of
 * it, or undefined when no rule matches it.
 */
export function computedStyle(
	element: Element,
	options: PseudoStyleOptions,
): ComputedStyle | undefined;
export function computedStyle(element: Element, options?: ComputedStyleOptions): ComputedStyle;
export function computedStyle(
	element: Element,
	options?: ComputedStyleOptions | PseudoStyleOptions,
): ComputedStyle | undefined {
	const copy = mirrorOf(element);
	return copy.style.computedStyle(copy.idOf(element), options);
}

/**
 * Brings every computed style in `document` up to date. Returns the elements whose style changed, with their
 * ancestors, and clears their mark.
 */
export function updateStyles(document: Document): Set<Element> {
	const copy = mirrorOf(document);
	const ids = copy.style.update();
	// Descendants first: an ancestor's mark clears only after theirs.
	for (const id of ids.toReversed()) {
		copy.style.tree.clearDirty(id, Dirty.Build);
	}
	copy.style.tree.clearDirty(0, Dirty.Build);
	return new Set(ids.map((id) => copy.nodeOf(id)));
}

/**
 * Writes a text control's dirty value to its copy, or with null clears it, so the control's default value applies
 * again. https://html.spec.whatwg.org/multipage/semantics-other.html#selector-placeholder-shown
 */
export function controlValueChanged(element: Element, value: string | null): void {
	if (value === null) {
		controlValues.delete(element);
	} else {
		controlValues.set(element, value);
	}
	const entry = entries.get(element);
	entry?.mirror.style.tree.setValue(entry.id, value);
}

/** Writes an element's user agent states to its copy. */
export function stateChanged(element: Element): void {
	const entry = entries.get(element);
	if (entry) {
		const active = getActiveElement(element.ownerDocument);
		entry.mirror.style.tree.setState(entry.id, stateOf(element, element.contains(active)));
	}
}

function select<T>(run: () => T): T {
	try {
		return run();
	} catch (error) {
		if (error instanceof SelectorError) {
			throw new DOMException(error.message, 'SyntaxError');
		}
		throw error;
	}
}

/**
 * The CSS animation and transition events `document`'s animations fired since the last call, in the order they are
 * dispatched. Take them each frame, after the frame's `setTime`.
 */
export function takeAnimationEvents(document: Document): AnimationEventOf[] {
	return mirrors.get(document)?.takeAnimationEvents() ?? [];
}

/** `node`'s id in its document's css copy, copying its tree first if it has none. */
export function styleIdOf(node: Node): number {
	return mirrorOf(node).idOf(node);
}

/** The element that has `id` in `document`'s css copy, or undefined for none, or one the page let go of. */
export function elementOfStyleId(document: Document, id: number): Element | undefined {
	const node = mirrors.get(document)?.nodeOf(id);
	return node instanceof Element ? node : undefined;
}

/** The css document that holds `document`'s copy and cascade. */
export function styleDocumentOf(document: Document): StyleDocument {
	return mirrorOf(document).style;
}

/** Changes what the document's media queries and `light-dark()` read, such as its window's color scheme. */
export function setStyleEnvironment(document: Document, changes: Partial<Environment>): void {
	mirrorOf(document).style.setEnvironment(changes);
}

/** An sRGB color the terminal reports, 0–255 a channel. */
export interface TerminalColor {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

/** The colors a terminal reports for its theme, as `setTerminalColors()` reads them. */
export interface TerminalColors {
	/** Its background, which tty blends over; set only once tty can blend. */
	readonly background?: TerminalColor;
	/** Its text color, which translucent ink mixes from; set with the background. */
	readonly foreground?: TerminalColor;
	/** Its 16 ANSI palette entries, by index, each undefined until the terminal reports it. */
	readonly palette?: readonly (TerminalColor | undefined)[];
}

/**
 * The colors the terminal reports, once tty can blend over its background. With a background, filled form controls
 * paint translucent state layers, and text on the UA accent takes the background's color, as inverse video does,
 * since a theme picks its palette to read on its background. Without one, controls paint opaque fills and accent
 * text is the palette's black. Each reported palette entry lets css compute that `-ansi-*` color, in mixes and
 * the UA accent among them, as the terminal draws it rather than as xterm's default.
 */
export function setTerminalColors(document: Document, colors: TerminalColors): void {
	const systemColors = systemColorsOf(colors);
	const translucent = colors.background !== undefined && colors.foreground !== undefined;
	const known = terminalColors.get(document);
	if (known && known.translucent === translucent && sameColors(known.systemColors, systemColors)) {
		return;
	}
	terminalColors.set(document, { systemColors, translucent });
	// A document whose copy isn't made yet reads the colors when it is.
	const copy = mirrors.get(document);
	if (copy) {
		copy.style.setEnvironment({ systemColors });
		if (known?.translucent !== translucent) {
			copy.style.replaceStyleSheet(copy.opaqueFills, translucent ? '' : opaqueFills);
		}
	}
}

/** Each document's last setTerminalColors() value, as the system colors it gives css. */
const terminalColors = new WeakMap<
	Document,
	{ systemColors: Environment['systemColors']; translucent: boolean }
>();

/**
 * The `-ansi-*` keyword for a computed color that is exactly a palette entry the terminal reported, as css
 * serializes it, or undefined for any other color. css computes a reported palette color to its value, so a plain
 * `-ansi-red` reads as the red the terminal reported; passing the keyword back lets tty draw it as the palette index,
 * which follows the terminal's theme when it changes. A mix of palette colors stays the color it computed to.
 */
export function paletteKeywordOf(document: Document, color: string): string | undefined {
	const systemColors = terminalColors.get(document)?.systemColors;
	if (!systemColors) {
		return undefined;
	}
	for (const name of PALETTE) {
		const value = systemColors[name];
		if (typeof value === 'number' && color === rgbText(value)) {
			return name;
		}
	}
	return undefined;
}

/** A packed 0xRRGGBB color as css serializes an opaque sRGB color. */
function rgbText(color: number): string {
	return `rgb(${(color >> 16) & 0xff}, ${(color >> 8) & 0xff}, ${color & 0xff})`;
}

/** The palette's keywords, by index, as css names them in `systemColors`. */
const PALETTE = [
	'-ansi-black',
	'-ansi-red',
	'-ansi-green',
	'-ansi-yellow',
	'-ansi-blue',
	'-ansi-magenta',
	'-ansi-cyan',
	'-ansi-white',
	'-ansi-bright-black',
	'-ansi-bright-red',
	'-ansi-bright-green',
	'-ansi-bright-yellow',
	'-ansi-bright-blue',
	'-ansi-bright-magenta',
	'-ansi-bright-cyan',
	'-ansi-bright-white',
] as const satisfies readonly (keyof Environment['systemColors'])[];

function systemColorsOf({
	background,
	foreground,
	palette = [],
}: TerminalColors): Environment['systemColors'] {
	const reported = PALETTE.flatMap((name, index) => {
		const color = palette[index];
		return color ? [[name, rgbOf(color)] as const] : [];
	});
	return {
		accentcolor: UA_ACCENT,
		accentcolortext: background ? rgbOf(background) : UA_ACCENT_TEXT,
		...(foreground ? { canvastext: rgbOf(foreground) } : {}),
		...Object.fromEntries(reported),
	};
}

function sameColors(a: Environment['systemColors'], b: Environment['systemColors']): boolean {
	const keys = Object.keys(a) as (keyof Environment['systemColors'])[];
	return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

function rgbOf({ r, g, b }: TerminalColor): number {
	return (r << 16) | (g << 8) | b;
}

export function matches(element: Element, selector: string): boolean {
	const copy = mirrorOf(element);
	return select(() => copy.style.matches(copy.idOf(element), selector));
}

export function querySelector(root: Node, selector: string): Element | null {
	const copy = mirrorOf(root);
	const id = select(() => copy.style.querySelector(copy.idOf(root), selector));
	return id === null ? null : copy.nodeOf(id);
}

export function querySelectorAll(root: Node, selector: string): Element[] {
	const copy = mirrorOf(root);
	const ids = select(() => copy.style.querySelectorAll(copy.idOf(root), selector));
	return ids.map((id) => copy.nodeOf(id));
}
