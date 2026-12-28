/* oxlint-disable bombshell-dev/max-params -- Layout helpers pass the element and rendering context explicitly. */
import { type ComputedStyle, type CssValue, serializeValue } from '@bomb.sh/css';
import {
	close,
	fit,
	fixed,
	grow,
	open,
	percent,
	text,
	type BorderSide,
	type Op,
	type RenderInfo,
	type SizingAxis,
} from '@bomb.sh/tty';
import { convert, parse } from 'hueful';
import { Element, Text, type Node } from '../dom.ts';
import { HTML_NS, SVG_NS } from '../dom/namespaces.ts';
import { paintControl, TEXT_DIM, type ControlPaint, type PlaceholderStyle } from './controls.ts';
import { computedStyle, updateStyles } from './style-document.ts';
import {
	CURSOR_KEYWORDS,
	type BorderStyleValue,
	type CursorValue,
	type TextDecorationStyleValue,
} from './style.ts';

type TTYContainerOptions = NonNullable<Parameters<typeof open>[1]>;
type TTYTextOptions = NonNullable<Parameters<typeof text>[1]>;
type TTYPointerShape = NonNullable<TTYContainerOptions['cursor']>;

/** The lines a decorating box propagates to the text inside it; `attrs` only ever holds strike. */
type Decoration = Readonly<Pick<TTYTextOptions, 'underline' | 'underlineColor' | 'attrs'>>;

const NO_DECORATION: Decoration = Object.freeze({});

/**
 * An outline, in cells: a ring `width` cells wide, `offset` cells out from the border box (inside it when
 * negative). Outlines take no space, so a ring overlaps whatever is around the box.
 */
interface Outline {
	/** Whole cells, or `thin`: lines inside the ring's edge cells, as a 1px border draws. */
	readonly width: number | 'thin';
	readonly offset: number;
	/** A color as CSS text, or `currentcolor`. */
	readonly color: string;
	/** Each corner's radius in cells, from the element's `border-radius`, which an outline follows. */
	readonly radius: Corners;
}

interface Corners {
	readonly tl: number;
	readonly tr: number;
	readonly bl: number;
	readonly br: number;
}

interface LayoutOptions {
	changes?: ReadonlySet<Node>;
	info?: RenderInfo;
}

/** What the terminal needs from an element's computed style. */
interface BoxStyle {
	readonly display: 'inline' | 'flex' | 'none';
	readonly direction: 'row' | 'column';
	readonly gap: number;
	readonly padding: Sides<number>;
	readonly borderStyle: BorderStyleValue;
	readonly border: Sides<number | 'thin'>;
	/** A color as CSS text, or `currentcolor`. */
	readonly borderColor: string;
	/** The element's own color; tty inherits the rest. */
	readonly color: string | undefined;
	/** The background color; a fully transparent one, such as the initial value, paints nothing and is left out. */
	readonly background: string | undefined;
	readonly cursor: CursorValue;
	readonly underline: boolean;
	readonly lineThrough: boolean;
	/** Whether the element's own `font-weight` draws bold, or undefined when it inherits its parent's. */
	readonly bold: boolean | undefined;
	readonly textDecorationStyle: TextDecorationStyleValue;
	readonly textDecorationColor: string;
	readonly textDecorationTransparent: boolean;
	/** The TTY color of the element's own `accent-color`, or undefined when it inherits its parent's. */
	readonly accent: string | undefined;
	/** The box's sizing across and down, or undefined where CSS leaves it to its content. */
	readonly width: SizingAxis | undefined;
	readonly height: SizingAxis | undefined;
	/** Whether overflowing content is clipped across and down: any `overflow` but `visible`. */
	readonly clip: { readonly horizontal: boolean; readonly vertical: boolean };
	/** The outline drawn around the border box, or undefined for none. */
	readonly outline: Outline | undefined;
}

/** A container being laid out: the children still to visit and the decoration their text inherits. */
interface OpenContainer {
	readonly children: Iterator<Node, undefined>;
	readonly decoration: Decoration;
	/**
	 * The TTY color of the container's inherited `accent-color`. Layout carries it down the tree instead of
	 * asking css for the inherited value, because css's inheriting `computedStyle()` copies every
	 * ancestor's style on each call, which makes deep trees lay out in quadratic time.
	 */
	readonly accent: string;
}

export class Layout {
	#lastIdNumber = 0;
	#stableIds = new WeakMap<Element, string>();
	#styles = new WeakMap<Element, BoxStyle>();
	/** The decoration each container was opened with, from its own and its ancestors' styles. */
	#decorations = new WeakMap<Element, Decoration>();
	/** The inherited accent color each element was last opened with. */
	#accents = new WeakMap<Element, string>();
	#root: Element;

	constructor(root: Element) {
		this.#root = root;
	}

	/** Serialize the root to TTY Ops, replaying subtrees absent from changes and unchanged in style. */
	*layout({ changes: notified, info }: LayoutOptions = {}): IterableIterator<Op> {
		const element = this.#root;
		const restyled = updateStyles(element.ownerDocument);
		const options: LayoutOptions = {
			info,
			changes: notified && new Set([...notified, ...restyled]),
		};
		const style = boxStyle(element);
		if (style.display === 'none') {
			return;
		}
		if (style.display === 'inline') {
			const content = collectInlineText(element);
			if (content !== '') {
				yield text(content, ttyTextOptions(style, textDecoration(style, NO_DECORATION)));
			}
			return;
		}

		const accent = style.accent ?? inheritedAccent(element);
		const replay = this.#replay(element, { inherited: NO_DECORATION, accent }, options);
		if (replay) {
			yield replay;
			return;
		}

		// Decorations propagate to the text of every descendant, so each open container carries its attributes.
		const decoration = textDecoration(style, NO_DECORATION);
		const control = this.#control(element, style, accent);
		const stack: OpenContainer[] = [
			{ children: control ? NO_CHILDREN : element.childNodes.values(), decoration, accent },
		];
		try {
			yield this.#open(element, style, { decoration, control, accent });
			if (style.outline) {
				yield* outlineOps(this.#idOf(element), style.outline);
			}
			if (control) {
				yield* control.ops;
			}
			let content = '';
			while (stack.length > 0) {
				const { children, decoration: inherited, accent: parentAccent } = stack.at(-1)!;
				const next = children.next();
				if (next.done) {
					if (!isWhitespaceOnly(content)) {
						yield text(content, { ...inherited });
					}
					content = '';
					stack.pop();
					yield close();
					continue;
				}
				const child = next.value;
				if (child instanceof Text) {
					content += child.data;
				} else if (child instanceof Element && isRendered(child)) {
					const childStyle = this.#style(child, options);
					if (childStyle.display === 'none') {
						continue;
					}
					if (!isWhitespaceOnly(content)) {
						yield text(content, { ...inherited });
					}
					content = '';
					if (childStyle.display === 'inline') {
						const inlineContent = collectInlineText(child);
						if (inlineContent !== '') {
							yield text(
								inlineContent,
								ttyTextOptions(childStyle, textDecoration(childStyle, inherited)),
							);
						}
					} else {
						const childAccent = childStyle.accent ?? parentAccent;
						const childReplay = this.#replay(child, { inherited, accent: childAccent }, options);
						if (childReplay) {
							yield childReplay;
						} else {
							const childDecoration = textDecoration(childStyle, inherited);
							const childControl = this.#control(child, childStyle, childAccent);
							stack.push({
								children: childControl ? NO_CHILDREN : child.childNodes.values(),
								decoration: childDecoration,
								accent: childAccent,
							});
							yield this.#open(child, childStyle, {
								decoration: childDecoration,
								control: childControl,
								accent: childAccent,
							});
							if (childStyle.outline) {
								yield* outlineOps(this.#idOf(child), childStyle.outline);
							}
							if (childControl) {
								yield* childControl.ops;
							}
						}
					}
				}
			}
		} finally {
			while (stack.length > 0) {
				stack.pop();
				yield close();
			}
		}
	}
	/**
	 * The topmost rendered box at cell (`x`, `y`) in the frame `info` describes. Inline
	 * elements are laid out as text inside their box, so a point over one resolves to that box.
	 */
	elementFromPoint(x: number, y: number, info: RenderInfo): Element | null {
		// Topmost first. Elements removed since the frame keep their place here but not in the tree.
		const ids = info.at(x, y);
		let hit: Element | null = null;
		let rank = ids.length;
		const stack: Element[] = [this.#root];
		while (rank > 0 && stack.length > 0) {
			const element = stack.pop()!;
			const id = this.#stableIds.get(element);
			const index = id === undefined ? -1 : ids.indexOf(id);
			if (index !== -1 && index < rank) {
				hit = element;
				rank = index;
			}
			for (const child of element.childNodes) {
				if (child instanceof Element && isRendered(child)) {
					stack.push(child);
				}
			}
		}
		return hit;
	}

	#replay(
		element: Element,
		{ inherited, accent }: { inherited: Decoration; accent: string },
		{ changes, info }: LayoutOptions,
	): Op | undefined {
		// A subtree replays only if it is unchanged and inherits the decoration and accent it was painted with.
		if (!changes || changes.has(element) || !info || this.#accents.get(element) !== accent) {
			return;
		}
		// A replay keeps the decoration its text was packed with, so a changed ancestor decoration re-lays it out.
		const style = this.#styles.get(element);
		const opened = this.#decorations.get(element);
		if (
			style === undefined ||
			opened === undefined ||
			!sameDecoration(opened, textDecoration(style, inherited))
		) {
			return;
		}
		const id = this.#stableIds.get(element);
		return id ? info.get(id)?.replay : undefined;
	}

	/**
	 * Unchanged elements keep the style they were last laid out with. A changed one is cached even when it isn't
	 * opened, so an element that turned `display: none` or inline stays that way in later frames.
	 */
	#style(element: Element, { changes }: LayoutOptions): BoxStyle {
		// Without changes, the whole tree is laid out from fresh styles.
		const cached =
			changes === undefined || changes.has(element) ? undefined : this.#styles.get(element);
		if (cached !== undefined) {
			return cached;
		}
		const style = boxStyle(element);
		this.#styles.set(element, style);
		return style;
	}

	#open(
		element: Element,
		style: BoxStyle,
		{
			decoration,
			control,
			accent,
		}: { decoration: Decoration; control?: ControlPaint; accent: string },
	): Op {
		const stableId = this.#idOf(element);
		this.#styles.set(element, style);
		this.#decorations.set(element, decoration);
		this.#accents.set(element, accent);
		const props = ttyContainerOptions(style);
		// The root element fills the viewport, as in a browser, so every cell has a box under it.
		if (element === element.ownerDocument.documentElement) {
			props.layout = {
				...props.layout,
				width: style.width ?? grow(),
				height: style.height ?? grow(),
			};
		}
		if (control) {
			// A control's default size is its content box, so padding and borders add to it. A CSS
			// `width` or `height` overrides it, as in browsers.
			const [horizontal, vertical] = boxEdges(style);
			const width =
				style.width ??
				(control.width === undefined ? undefined : fixed(control.width + horizontal));
			props.layout = {
				...props.layout,
				...(width === undefined ? {} : { width }),
				height: style.height ?? fixed(control.height + vertical),
			};
		}
		return open(stableId, props);
	}

	#idOf(element: Element): string {
		let stableId = this.#stableIds.get(element);
		if (!stableId) {
			stableId = `${element.nodeName}: ${this.#lastIdNumber++}`;
			this.#stableIds.set(element, stableId);
		}
		return stableId;
	}

	/**
	 * What a form control paints in place of its children. Its text takes the control's own
	 * decoration, not its ancestors', as form controls don't inherit text decoration in browsers.
	 */
	#control(element: Element, style: BoxStyle, accent: string): ControlPaint | undefined {
		return paintControl(element, {
			id: this.#idOf(element),
			decoration: textDecoration(style, NO_DECORATION),
			accent,
			placeholder: placeholderStyle(element),
		});
	}
}

/** The cells padding and borders take up across and down an element's box. A `thin` border takes none. */
function boxEdges({ padding, border, borderStyle }: BoxStyle): [number, number] {
	const cells = (width: number | 'thin'): number =>
		borderStyle !== 'none' && width !== 'thin' ? width : 0;
	return [
		padding.left + padding.right + cells(border.left) + cells(border.right),
		padding.top + padding.bottom + cells(border.top) + cells(border.bottom),
	];
}

const NO_CHILDREN: Iterator<Node, undefined> = [][Symbol.iterator]();

// Elements the UA stylesheet hides with `display: none` that can hold text.
const UNRENDERED_HTML_ELEMENTS = new Set(['head', 'title', 'script', 'style', 'template']);

function isRendered(element: Element): boolean {
	// A terminal can't paint SVG, so its text (`<title>`, `<text>`) isn't laid out either.
	if (element.namespaceURI === SVG_NS) {
		return false;
	}
	return !(element.namespaceURI === HTML_NS && UNRENDERED_HTML_ELEMENTS.has(element.localName));
}

/** Inline elements collect descendant text using the outer element's styles. */
function collectInlineText(element: Element): string {
	let content = '';
	const stack = [element.childNodes.values()];
	while (stack.length > 0) {
		const next = stack.at(-1)!.next();
		if (next.done) {
			stack.pop();
		} else if (next.value instanceof Text) {
			content += next.value.data;
		} else if (next.value instanceof Element && isRendered(next.value)) {
			stack.push(next.value.childNodes.values());
		}
	}
	return content;
}

/**
 * Map a layout container element's styles to TTY options. The mapping is sparse so that even though we have a
 * completely known computed style, we only send through to WASM enough information to render.
 */
function ttyContainerOptions(style: BoxStyle): TTYContainerOptions {
	const props: TTYContainerOptions = {};
	if (style.color !== undefined) {
		props.color = style.color;
	}
	if (style.background !== undefined) {
		props.bg = style.background;
	}
	const layout: NonNullable<typeof props.layout> = {};
	if (style.direction === 'column') {
		layout.direction = 'ttb';
	}
	if (style.gap !== 0) {
		layout.gap = style.gap;
	}

	const { border, borderStyle } = style;
	if (borderStyle !== 'none' && (border.top || border.right || border.bottom || border.left)) {
		// tty draws a thin side itself, in the border's style where the line can take one.
		const side = (width: number | 'thin'): BorderSide =>
			width === 'thin' && borderStyle !== 'solid' ? { width, style: borderStyle } : width;
		props.border = nonZeroSides<BorderSide>({
			top: side(border.top),
			right: side(border.right),
			bottom: side(border.bottom),
			left: side(border.left),
		});
		if (style.borderColor !== 'currentcolor') {
			props.border.color = style.borderColor;
		}
	}

	const { top, right, bottom, left } = style.padding;
	if (top || right || bottom || left) {
		layout.padding = nonZeroSides(style.padding);
	}
	if (style.width !== undefined) {
		layout.width = style.width;
	}
	if (style.height !== undefined) {
		layout.height = style.height;
	}
	const { horizontal, vertical } = style.clip;
	if (horizontal || vertical) {
		props.clip = { ...(horizontal ? { horizontal } : {}), ...(vertical ? { vertical } : {}) };
	}

	const cursor = pointerShape(style.cursor);
	if (cursor !== undefined) {
		props.cursor = cursor;
	}
	// Even an empty layout object makes TTY pack the entire layout block.
	if (Object.keys(layout).length > 0) {
		props.layout = layout;
	}
	return props;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Sides<T> = Record<(typeof SIDES)[number], T>;

function nonZeroSides<T>(sides: Sides<T>): Partial<Sides<T>> {
	const result: Partial<Sides<T>> = {};
	for (const side of SIDES) {
		if (sides[side] !== 0) {
			result[side] = sides[side];
		}
	}
	return result;
}

/**
 * The TTY pointer shape for a cursor keyword. `auto` sends nothing, so the
 * pointer shape of the nearest ancestor with one shows through; keywords TTY
 * lacks fall back to their closest shape.
 */
function pointerShape(cursor: CursorValue): TTYPointerShape | undefined {
	switch (cursor) {
		case 'auto':
			return undefined;
		case 'col-resize':
			return 'ew-resize';
		case 'row-resize':
			return 'ns-resize';
		case 'all-scroll':
			return 'move';
		default:
			return cursor;
	}
}

function ttyTextOptions(style: BoxStyle, decoration: Decoration): TTYTextOptions {
	const options: TTYTextOptions = { ...decoration };
	if (style.color !== undefined) {
		options.color = style.color;
	}
	if (style.background !== undefined) {
		options.bg = style.background;
	}
	return options;
}

/** The text attribute bit for strikethrough. */
const ATTR_STRIKE = 0x40;
/** The text attribute bit for bold. */
const ATTR_BOLD = 0x01;
/** The lightest weight a terminal draws bold, CSS's `semi-bold`. */
const BOLD_WEIGHT = 600;

/**
 * The lines for an element's text. An element's own underline replaces the one its ancestors
 * propagate, since a terminal cell holds one underline; a line-through adds to theirs. `none`
 * cannot remove a propagated line. A `currentcolor` underline follows the text's color; a
 * terminal draws a line-through in the text's color only, so the style and color are the
 * underline's alone.
 */
function textDecoration(style: BoxStyle, inherited: Decoration): Decoration {
	const inheritedAttrs = inherited.attrs ?? 0;
	// `font-weight` is inherited: an element that doesn't set one keeps its parent's.
	const bold = style.bold === undefined ? inheritedAttrs & ATTR_BOLD : style.bold ? ATTR_BOLD : 0;
	if (!style.underline && !style.lineThrough && bold === (inheritedAttrs & ATTR_BOLD)) {
		return inherited;
	}
	const decoration: { -readonly [K in keyof Decoration]: Decoration[K] } = {};
	// A transparent underline draws nothing (tty hides it too), but CSS still draws the
	// ancestors' underlines beneath it. A text carries one underline, so the nearest
	// visible one wins.
	if (style.underline && !style.textDecorationTransparent) {
		decoration.underline = style.textDecorationStyle;
		if (style.textDecorationColor !== 'currentcolor') {
			decoration.underlineColor = style.textDecorationColor;
		}
	} else if (inherited.underline !== undefined) {
		decoration.underline = inherited.underline;
		if (inherited.underlineColor !== undefined) {
			decoration.underlineColor = inherited.underlineColor;
		}
	}
	const attrs = (style.lineThrough ? ATTR_STRIKE : inheritedAttrs & ATTR_STRIKE) | bold;
	if (attrs !== 0) {
		decoration.attrs = attrs;
	}
	return decoration;
}

function sameDecoration(a: Decoration, b: Decoration): boolean {
	return (
		a.underline === b.underline && a.underlineColor === b.underlineColor && a.attrs === b.attrs
	);
}

/**
 * An element's outline, from `outline-style`, `outline-width`, `outline-color` and `outline-offset`. Lengths are
 * read as cells, as padding is, but any visible outline is at least one cell wide. `auto` is the user agent's own
 * focus ring: the thinnest ring a terminal draws, lines inside the edge cells of the element's border box in its
 * accent, so it covers none of what sits flush around the element and adds nothing to the outline's offset.
 */
function outlineOf(element: Element, style: ComputedStyle): Outline | undefined {
	const outlineStyle = keyword(style.get('outline-style'));
	if (outlineStyle === undefined || outlineStyle === 'none' || outlineStyle === 'hidden') {
		return undefined;
	}
	const px = lengthPx(style, 'outline-width');
	if (!(px > 0)) {
		return undefined;
	}
	const color = style.get('outline-color');
	if (isTransparent(color)) {
		return undefined;
	}
	const offset = lengthPx(style, 'outline-offset');
	const ring = outlineStyle === 'auto';
	return {
		width: ring ? 'thin' : Math.max(1, Math.round(px)),
		offset: Number.isFinite(offset) ? Math.round(offset) : 0,
		// `auto`, the initial color, is the accent on a focus ring and the text color on any other outline, as in browsers.
		color:
			keyword(color) !== 'auto'
				? colorText(element, style, 'outline-color')
				: ring
					? (accentOf(element, style) ?? inheritedAccent(element))
					: 'currentcolor',
		radius: {
			tl: radiusCells(style, 'border-top-left-radius'),
			tr: radiusCells(style, 'border-top-right-radius'),
			bl: radiusCells(style, 'border-bottom-left-radius'),
			br: radiusCells(style, 'border-bottom-right-radius'),
		},
	};
}

/**
 * A corner radius in cells, read as padding is. An elliptical radius takes its horizontal length, and a percentage,
 * which is of the box's size, isn't known before layout, so it reads as none.
 */
function radiusCells(style: ComputedStyle, property: string): number {
	const value = style.get(property);
	const first = value?.type === 'list' ? value.items[0] : value;
	return first?.type === 'number' && first.unit === 'px' ? Math.max(0, Math.round(first.value)) : 0;
}

/**
 * The ring an outline draws: a box floating over its element, centred on it and grown past its border box on
 * every side, with only a border. It takes no space and lets the pointer through to what is under it.
 */
function* outlineOps(id: string, { width, offset, color, radius }: Outline): IterableIterator<Op> {
	const out = (width === 'thin' ? 0 : width) + offset;
	yield open(`${id} outline`, {
		layout: { width: grow(), height: grow() },
		floating: {
			attachTo: 'parent',
			attachPoints: { element: 'center-center', parent: 'center-center' },
			expand: { width: out, height: out },
			pointerCaptureMode: 'passthrough',
			zIndex: 1,
		},
		border: {
			top: width,
			right: width,
			bottom: width,
			left: width,
			...(color === 'currentcolor' ? {} : { color }),
		},
		// The ring follows the corners outward, as it does in browsers.
		...(radius.tl || radius.tr || radius.bl || radius.br ? { cornerRadius: radius } : {}),
	});
	yield close();
}

/** CSS px in one terminal cell, across and down. */
const CELL = { width: 8, height: 16 } as const;

/**
 * A border width in cells. A `thin` (1px) border draws as a line inside the box's edge cells, an underline for a
 * bottom border. Anything wider takes at least one whole cell, so `medium` and `thick` draw box lines.
 */
function borderCells(px: number, cell: number): number | 'thin' {
	if (!(px > 0)) {
		return 0;
	}
	return px <= 1 ? 'thin' : Math.max(1, Math.round(px / cell));
}

/** A length's used value in px; a plain px value is read without a trip into the engine. */
function lengthPx(style: ComputedStyle, property: string): number {
	const value = style.get(property);
	if (value?.type === 'number' && value.unit === 'px') {
		return Math.max(0, value.value);
	}
	return style.usedLength(property);
}

/** A length in cells. Until tty takes CSS px, ui keeps one cell per px. */
function lengthCells(style: ComputedStyle, property: string): number {
	const px = lengthPx(style, property);
	return Number.isFinite(px) ? Math.round(px) : 0;
}

/**
 * A box's sizing on one axis from `width`, `min-width` and `max-width` (or the height ones), or undefined
 * when all three leave it to the content. A percentage is of the parent's size, as tty's `percent()` is.
 */
function sizing(style: ComputedStyle, axis: 'width' | 'height'): SizingAxis | undefined {
	const size = lengthOrPercent(style, axis);
	if (size !== undefined) {
		return typeof size === 'number' ? fixed(size) : size;
	}
	const min = lengthOrPercent(style, `min-${axis}`);
	const max = lengthOrPercent(style, `max-${axis}`);
	// tty's fit() bounds are cells; a percentage bound has no fit() form, so it is left to the content.
	const minCells = typeof min === 'number' ? min : 0;
	const maxCells = typeof max === 'number' ? max : 0;
	return minCells === 0 && maxCells === 0 ? undefined : fit(minCells, maxCells);
}

/** A length in cells, a percentage as tty's `percent()`, or undefined for `auto` and `none`. */
function lengthOrPercent(style: ComputedStyle, property: string): number | SizingAxis | undefined {
	const value = style.get(property);
	if (value === undefined || value.type === 'keyword') {
		return undefined;
	}
	if (value.type === 'number' && value.unit === '%') {
		return percent(value.value / 100);
	}
	return lengthCells(style, property);
}

/** Whether `overflow-x` or `overflow-y` clips: every value but `visible` does. */
function clips(style: ComputedStyle, property: string): boolean {
	const value = keyword(style.get(property));
	return value !== undefined && value !== 'visible';
}

/** Whether a computed color paints nothing. System colors are opaque palette entries. */
function isTransparent(color: CssValue | undefined): boolean {
	return color === undefined || (color.type === 'color' && color.alpha === 0);
}

function keyword(value: CssValue | undefined): string | undefined {
	return value?.type === 'keyword' ? value.value : undefined;
}

const BORDER_STYLES = new Set<string>(['solid', 'double', 'dotted', 'dashed']);

/** The first drawn side's style, since tty draws every side in one. Other drawn styles draw solid. */
function borderStyleOf(style: ComputedStyle): BorderStyleValue {
	for (const side of SIDES) {
		const value = keyword(style.get(`border-${side}-style`));
		if (value !== undefined && value !== 'none' && value !== 'hidden') {
			return BORDER_STYLES.has(value) ? (value as BorderStyleValue) : 'solid';
		}
	}
	return 'none';
}

function displayOf(style: ComputedStyle): BoxStyle['display'] {
	const display = keyword(style.get('display'));
	if (display === 'none') {
		return 'none';
	}
	return display === 'inline' ? 'inline' : 'flex';
}

const CURSORS: ReadonlySet<string> = new Set<string>(CURSOR_KEYWORDS);

function boxStyle(element: Element): BoxStyle {
	// tty inherits color and cursor itself, so only the element's own values are read.
	const style = computedStyle(element, { inherit: false });
	const direction = keyword(style.get('flex-direction'))?.startsWith('column') ? 'column' : 'row';
	const lines = style.get('text-decoration-line');
	const lineKeywords =
		lines?.type === 'list' ? lines.items.map((item) => keyword(item)) : [keyword(lines)];
	const decorationColor = style.get('text-decoration-color');
	const cursor = keyword(style.get('cursor')) ?? 'auto';
	const color = style.get('color');
	const background = style.get('background-color');
	const decorationStyle = keyword(style.get('text-decoration-style')) ?? 'solid';
	const weight = style.get('font-weight');
	return {
		display: displayOf(style),
		direction,
		gap: lengthCells(style, direction === 'column' ? 'row-gap' : 'column-gap'),
		padding: {
			top: lengthCells(style, 'padding-top'),
			right: lengthCells(style, 'padding-right'),
			bottom: lengthCells(style, 'padding-bottom'),
			left: lengthCells(style, 'padding-left'),
		},
		borderStyle: borderStyleOf(style),
		border: {
			top: borderCells(lengthPx(style, 'border-top-width'), CELL.height),
			right: borderCells(lengthPx(style, 'border-right-width'), CELL.width),
			bottom: borderCells(lengthPx(style, 'border-bottom-width'), CELL.height),
			left: borderCells(lengthPx(style, 'border-left-width'), CELL.width),
		},
		borderColor: colorText(element, style, 'border-top-color'),
		color: color === undefined ? undefined : colorText(element, style, 'color') || undefined,
		background: isTransparent(background)
			? undefined
			: colorText(element, style, 'background-color'),
		cursor: (CURSORS.has(cursor) ? cursor : 'auto') as CursorValue,
		underline: lineKeywords.includes('underline'),
		lineThrough: lineKeywords.includes('line-through'),
		bold: weight?.type === 'number' ? weight.value >= BOLD_WEIGHT : undefined,
		textDecorationStyle: decorationStyle as TextDecorationStyleValue,
		textDecorationColor: colorText(element, style, 'text-decoration-color'),
		textDecorationTransparent: isTransparent(decorationColor),
		accent: accentOf(element, style),
		width: sizing(style, 'width'),
		height: sizing(style, 'height'),
		clip: { horizontal: clips(style, 'overflow-x'), vertical: clips(style, 'overflow-y') },
		outline: outlineOf(element, style),
	};
}

type ColorMix = Extract<CssValue, { type: 'color-mix' }>;

/**
 * A color property as CSS text tty can read. tty reads neither `color-mix()`, which css leaves unresolved
 * when it names `currentcolor`, nor the `color(srgb …)` form css computes other mixes to, so both become
 * `rgb()` here.
 *
 * TEMPORARY: color conversion belongs in `@bomb.sh/css`. Remove this shim, with `mixColor()`,
 * `rgbaOf()` and `currentColor()`, once css resolves `currentcolor` mixes and serializes computed colors
 * in a form tty reads.
 */
function colorText(element: Element, style: ComputedStyle, property: string): string {
	const value = style.get(property);
	if (value?.type === 'color-mix') {
		return mixColor(element, property, value);
	}
	if (value?.type === 'color' && value.space === 'srgb' && !value.legacy) {
		return rgbText(srgbChannels(value));
	}
	return paletteColor(style.getPropertyValue(property));
}

/**
 * How a text control's placeholder draws, from its `::placeholder` style: its color, and faint where its opacity is
 * under 1, as a terminal can only fade text that way. Faint, in the control's own color, where no rule styles it.
 */
function placeholderStyle(element: Element): PlaceholderStyle {
	if (!element.hasAttributeNS(null, 'placeholder')) {
		return {};
	}
	const style = computedStyle(element, { pseudo: '::placeholder' });
	if (!style) {
		return { attrs: TEXT_DIM };
	}
	const opacity = style.get('opacity');
	const faint = opacity?.type === 'number' && opacity.value < 1;
	// The control's own color already paints its content, so only a different one is passed on.
	const color = colorText(element, style, 'color');
	const own = colorText(element, computedStyle(element), 'color');
	return { ...(color && color !== own ? { color } : {}), ...(faint ? { attrs: TEXT_DIM } : {}) };
}

/** The user agent's accent, which `accent-color: auto` and `AccentColor` resolve to. */
const UA_ACCENT = '-ansi-cyan';
/** Text drawn on the user agent's accent, which `AccentColorText` resolves to. */
const UA_ACCENT_TEXT = '-ansi-black';

/** A color as tty reads it: the accent system colors resolve to the palette, the rest pass through. */
function paletteColor(color: string): string {
	return color === 'accentcolor' ? UA_ACCENT : color === 'accentcolortext' ? UA_ACCENT_TEXT : color;
}

/** An element's own `accent-color`, or undefined when it doesn't set one; `auto` is the UA accent. */
function accentOf(element: Element, style: ComputedStyle): string | undefined {
	const value = style.get('accent-color');
	if (value === undefined) {
		return undefined;
	}
	return keyword(value) === 'auto' ? UA_ACCENT : colorText(element, style, 'accent-color');
}

/** The accent an element inherits from its ancestors outside the layout root. */
function inheritedAccent(element: Element): string {
	const ancestors: Element[] = [];
	for (let parent = element.parentElement; parent; parent = parent.parentElement) {
		ancestors.unshift(parent);
	}
	return ancestors.reduce(
		(accent, ancestor) => accentOf(ancestor, computedStyle(ancestor, { inherit: false })) ?? accent,
		UA_ACCENT,
	);
}

type Rgba = [number, number, number, number];

function rgbText([r, g, b, a]: Rgba): string {
	return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${Math.round(a * 1000) / 1000})`;
}

function srgbChannels(value: Extract<CssValue, { type: 'color' }>): Rgba {
	const [r, g, b] = value.channels.map((channel) => (channel ?? 0) * 255);
	return [r!, g!, b!, value.alpha ?? 1];
}

/** A color's sRGB channels (0–255) and alpha, or null for a palette color or one hueful can't read. */
function rgbaOf(value: CssValue): Rgba | null {
	if (value.type === 'color' && value.space === 'srgb' && !value.legacy) {
		return srgbChannels(value);
	}
	const parsed = parse(serializeValue(value));
	if (!parsed || parsed.space === 'cmyk') {
		return null;
	}
	const [r, g, b, a = 1] = convert(parsed.space, 'rgb', parsed.value as never);
	return [r, g, b, a];
}

/**
 * Mix in sRGB with premultiplied alpha (CSS Color 5 §2). `currentcolor` is the element's color, or the
 * parent's in `color` itself. A palette color can't take part in a mix, so a mix with one paints that
 * color. A mix in another space is left to tty's inherited color.
 */
function mixColor(element: Element, property: string, mix: ColorMix): string {
	const unresolved = property === 'color' ? '' : 'currentcolor';
	if (mix.space !== 'srgb' || mix.items.length !== 2 || mix.items.some((item) => item.calc)) {
		return unresolved;
	}
	const colors: Rgba[] = [];
	for (const item of mix.items) {
		const color = operand(element, property, item.color);
		const rgba = color === undefined ? null : rgbaOf(color);
		if (!rgba) {
			// A palette color, or the terminal's own foreground.
			return color === undefined ? unresolved : paletteColor(serializeValue(color));
		}
		colors.push(rgba);
	}
	const [given1, given2] = mix.items.map((item) => item.percentage);
	const p1 = given1 ?? (given2 === null || given2 === undefined ? 50 : 100 - given2);
	const p2 = given2 ?? 100 - p1;
	const total = p1 + p2;
	if (total === 0) {
		return unresolved;
	}
	const weights = [p1 / total, p2 / total];
	const alpha = colors[0]![3] * weights[0]! + colors[1]![3] * weights[1]!;
	const channel = (index: number): number =>
		alpha === 0
			? 0
			: (colors[0]![index]! * colors[0]![3] * weights[0]! +
					colors[1]![index]! * colors[1]![3] * weights[1]!) /
				alpha;
	return rgbText([channel(0), channel(1), channel(2), alpha * (Math.min(total, 100) / 100)]);
}

function isCurrentColor(value: CssValue): boolean {
	return value.type === 'keyword' && value.value === 'currentcolor';
}

/** A mix's color with `currentcolor` and any nested mix resolved, or undefined for the terminal's own foreground. */
function operand(element: Element, property: string, value: CssValue): CssValue | undefined {
	if (isCurrentColor(value)) {
		return currentColor(element, property);
	}
	return value.type === 'color-mix' ? colorValue(mixColor(element, property, value)) : value;
}

/**
 * The color `currentcolor` names for `property`, or undefined for the terminal's own foreground. A
 * `currentcolor` mix in `color` inherits unresolved, so it is resolved where it was declared, against
 * that element's parent, not again at each descendant.
 */
function currentColor(element: Element, property: string): CssValue | undefined {
	for (
		let owner = property === 'color' ? element.parentElement : element;
		owner;
		owner = owner.parentElement
	) {
		const own = computedStyle(owner, { inherit: false }).get('color');
		// No declaration, or `color: currentcolor`, which is `inherit`.
		if (own === undefined || isCurrentColor(own)) continue;
		return own.type === 'color-mix' ? colorValue(mixColor(owner, 'color', own)) : own;
	}
	return undefined;
}

/** A resolved mix, given as CSS text, as a color value; a palette keyword stays a keyword. */
function colorValue(serialized: string): CssValue | undefined {
	const parsed = parse(serialized);
	if (!parsed) {
		return serialized === '' || serialized === 'currentcolor'
			? undefined
			: { type: 'keyword', value: serialized };
	}
	const [r, g, b, a = 1] = convert(parsed.space, 'rgb', parsed.value as never);
	return {
		type: 'color',
		space: 'srgb',
		channels: [r / 255, g / 255, b / 255],
		alpha: a,
		legacy: false,
	};
}

/**
 * A run of text between a box's children that is only ASCII whitespace. Every box lays out as a
 * flex container, and a flex container drops such runs instead of making them items (CSS Flexbox §4).
 */
function isWhitespaceOnly(content: string): boolean {
	return /^[\t\n\f\r ]*$/.test(content);
}
