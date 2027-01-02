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
import { renderedChildNodes } from '../html/details-content.ts';
import {
	paintControl,
	scrollsToCaret,
	type ControlPart,
	type PartStyle,
	TEXT_DIM,
	type ControlPaint,
	type PlaceholderStyle,
} from './controls.ts';
import {
	computedStyle,
	paletteKeywordOf,
	UA_ACCENT,
	UA_ACCENT_TEXT,
	updateStyles,
} from './style-document.ts';
import { linearTransform, type Linear, turnText } from './transform.ts';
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
 * An outline, in cells: a ring `width` cells wide on each axis, `offset` cells out from the border box (inside it
 * when negative). Outlines take no space, so a ring overlaps whatever is around the box.
 */
interface Outline {
	/** The ring's line weight in cells: across for its left and right sides, down for its top and bottom. */
	readonly width: { readonly across: number; readonly down: number };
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
	/** The lines css propagates to the element's text, and bold from its inherited `font-weight`. */
	readonly decoration: Decoration;
	/** The box's sizing across and down, or undefined where CSS leaves it to its content. */
	readonly width: SizingAxis | undefined;
	readonly height: SizingAxis | undefined;
	/** Whether overflowing content is clipped across and down: any `overflow` but `visible`. */
	readonly clip: { readonly horizontal: boolean; readonly vertical: boolean };
	/** The outline drawn around the border box, or undefined for none. */
	readonly outline: Outline | undefined;
	/**
	 * How the box's transform turns, flips or stretches it, or undefined for not at all. A terminal can't draw a
	 * box at an angle, so only a box that holds one glyph with a turned form shows it. Inline boxes take no
	 * transform (CSS Transforms 1 §3).
	 */
	readonly turn: Linear | undefined;
}

type GeneratedPseudo = '::before' | '::after';

/** A `::before` or `::after` box with the text its `content` draws. */
interface Generated {
	readonly pseudo: GeneratedPseudo;
	readonly style: BoxStyle;
	readonly content: string;
}

/**
 * A container being laid out: the children still to visit, its `::before` and `::after` boxes among them, the
 * decoration of its own text, and the transform that turns that text where it is one glyph.
 */
interface OpenContainer {
	readonly id: string;
	readonly children: Iterator<Node | Generated, undefined>;
	readonly decoration: Decoration;
	readonly turn: Linear | undefined;
}

export class Layout {
	#lastIdNumber = 0;
	#stableIds = new WeakMap<Element, string>();
	#styles = new WeakMap<Element, BoxStyle>();
	#root: Element;
	/** The last frame's render info, which holds each box's size and where scrolled clips ended up. */
	#info: RenderInfo | undefined;
	/** Boxes the last layout drew before it had their size, which the next one lays out afresh. */
	#unmeasured = new Set<Element>();
	#remeasure = new Set<Element>();

	constructor(root: Element) {
		this.#root = root;
	}

	/**
	 * Whether the last layout drew a box it had no size for yet, such as an inset outline the first time, so the
	 * next frame, laid out with this one's info, draws it right.
	 */
	get unmeasured(): boolean {
		return this.#unmeasured.size > 0;
	}

	/** Serialize the root to TTY Ops, replaying subtrees absent from changes and unchanged in style. */
	*layout({ changes: notified, info }: LayoutOptions = {}): IterableIterator<Op> {
		const element = this.#root;
		this.#info = info;
		this.#remeasure = this.#unmeasured;
		this.#unmeasured = new Set();
		const restyled = updateStyles(element.ownerDocument);
		// A restyled element this frame doesn't reach, under a `display: none` ancestor, is laid out from a fresh
		// style once it shows rather than from the one cached before it changed.
		for (const changed of restyled) {
			this.#styles.delete(changed);
		}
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
				yield text(content, ttyTextOptions(style));
			}
			return;
		}

		const replay = this.#replay(element, options);
		if (replay) {
			yield replay;
			return;
		}

		const stack: OpenContainer[] = [];
		try {
			yield* this.#open(element, style, stack);
			let content = '';
			while (stack.length > 0) {
				const { children, decoration, turn } = stack.at(-1)!;
				const next = children.next();
				if (next.done) {
					if (!isWhitespaceOnly(content)) {
						yield text(turn ? turnText(content, turn) : content, { ...decoration });
					}
					content = '';
					stack.pop();
					yield close();
					continue;
				}
				const child = next.value;
				if (child instanceof Text) {
					content += child.data;
				} else if (isGenerated(child)) {
					if (!isWhitespaceOnly(content)) {
						yield text(content, { ...decoration });
					}
					content = '';
					yield* this.#generated(stack.at(-1)!, child);
				} else if (child instanceof Element && isRendered(child)) {
					const childStyle = this.#style(child, options);
					if (childStyle.display === 'none') {
						continue;
					}
					if (!isWhitespaceOnly(content)) {
						yield text(content, { ...decoration });
					}
					content = '';
					if (childStyle.display === 'inline') {
						const inlineContent = collectInlineText(child);
						if (inlineContent !== '') {
							yield text(inlineContent, ttyTextOptions(childStyle));
						}
					} else {
						const childReplay = this.#replay(child, options);
						if (childReplay) {
							yield childReplay;
						} else {
							yield* this.#open(child, childStyle, stack);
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
	/** A `::before` or `::after` box of the container on top of the stack, with its content. */
	*#generated(
		container: OpenContainer,
		{ pseudo, style, content }: Generated,
	): IterableIterator<Op> {
		if (style.display === 'inline') {
			yield text(content, ttyTextOptions(style));
			return;
		}
		yield open(`${container.id} ${pseudo}`, ttyContainerOptions(style));
		if (!isWhitespaceOnly(content)) {
			yield text(style.turn ? turnText(content, style.turn) : content, { ...style.decoration });
		}
		yield close();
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
			for (const child of renderedChildNodes(element)) {
				if (child instanceof Element && isRendered(child)) {
					stack.push(child);
				}
			}
		}
		return hit;
	}

	#replay(element: Element, { changes, info }: LayoutOptions): Op | undefined {
		// A subtree replays only if it is unchanged. A change to an inherited property or a propagated decoration
		// restyles the descendants it reaches, so they show up in changes.
		if (!changes || changes.has(element) || !info || !this.#styles.has(element)) {
			return;
		}
		for (const unmeasured of this.#remeasure) {
			if (element.contains(unmeasured)) {
				return;
			}
		}
		const active = element.ownerDocument.activeElement;
		if (active && scrollsToCaret(active) && element.contains(active)) {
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

	/**
	 * Opens a container and pushes it on `stack`, then paints a form control's content in place of its children.
	 * Each open container carries the decoration of its own text, which css resolves from its ancestors.
	 */
	*#open(element: Element, style: BoxStyle, stack: OpenContainer[]): IterableIterator<Op> {
		const control = this.#control(element, style);
		const stableId = this.#idOf(element);
		// A control paints its own parts in place of its children and generated content, as a replaced element does.
		const before = control ? undefined : generated(element, '::before');
		const after = control ? undefined : generated(element, '::after');
		stack.push({
			id: stableId,
			children: control ? NO_CHILDREN : withGenerated(renderedChildNodes(element), before, after),
			decoration: style.decoration,
			turn: style.turn && !before && !after && holdsOnlyText(element) ? style.turn : undefined,
		});
		this.#styles.set(element, style);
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
				(control.width !== undefined
					? fixed(control.width + horizontal)
					: control.minWidth !== undefined
						? fit(control.minWidth + horizontal)
						: undefined);
			props.layout = {
				...props.layout,
				...(width === undefined ? {} : { width }),
				height: style.height ?? fixed(control.height + vertical),
			};
		}
		yield open(stableId, props);
		if (style.outline) {
			const size = this.#info?.get(stableId)?.bounds;
			if (!size && style.outline.width.across + style.outline.offset < 0) {
				this.#unmeasured.add(element);
			}
			yield* outlineOps(stableId, style.outline, { clip: style.clip, size });
		}
		if (control) {
			yield* control.ops;
		}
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
	 * What a form control paints in place of its children. Controls are inline-blocks in the UA
	 * stylesheet, so css propagates no ancestor's decoration into them, as in browsers.
	 */
	#control(element: Element, style: BoxStyle): ControlPaint | undefined {
		const id = this.#idOf(element);
		return paintControl(element, {
			id,
			decoration: style.decoration,
			part: (pseudo) => partStyle(element, pseudo),
			placeholder: placeholderStyle(element),
			scrolled: this.#info?.get(`${id} content`)?.offset,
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
	const inline = (of: Element): Iterator<Node | Generated, undefined> =>
		withGenerated(renderedChildNodes(of), generated(of, '::before'), generated(of, '::after'));
	const stack = [inline(element)];
	while (stack.length > 0) {
		const next = stack.at(-1)!.next();
		if (next.done) {
			stack.pop();
		} else if (next.value instanceof Text) {
			content += next.value.data;
		} else if (isGenerated(next.value)) {
			content += next.value.content;
		} else if (next.value instanceof Element && isRendered(next.value)) {
			stack.push(inline(next.value));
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

function ttyTextOptions(style: BoxStyle): TTYTextOptions {
	const options: TTYTextOptions = { ...style.decoration };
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
 * The lines css propagates to an element's text, outermost first. A terminal cell holds one underline, so the
 * nearest visible one draws: a transparent underline draws nothing (tty hides it too), but CSS still draws the
 * ancestors' underlines beneath it. A line-through draws in the text's color only, so the style and color are the
 * underline's alone.
 */
function textDecoration(style: ComputedStyle, bold: boolean, textColor: string): Decoration {
	const decorations = style.textDecorations;
	if (decorations.length === 0 && !bold) {
		return NO_DECORATION;
	}
	const decoration: { -readonly [K in keyof Decoration]: Decoration[K] } = {};
	const underline = decorations.findLast(
		({ lines, color }) => lines.includes('underline') && !isTransparent(color),
	);
	if (underline !== undefined) {
		decoration.underline = underline.style as TextDecorationStyleValue;
		// css resolves `currentcolor` to the decorating box's color; it stays only where no color is known. An
		// underline in the text's own color is left to tty, which draws it in the text color, so it follows the
		// text without a repaint. Only a different color, such as an ancestor's, is sent.
		const color = valueColorText(underline.color);
		if (color !== 'currentcolor' && color !== textColor) {
			decoration.underlineColor = color;
		}
	}
	const strike = decorations.some(({ lines }) => lines.includes('line-through'));
	const attrs = (strike ? ATTR_STRIKE : 0) | (bold ? ATTR_BOLD : 0);
	if (attrs !== 0) {
		decoration.attrs = attrs;
	}
	return decoration;
}

/**
 * A computed decoration color as CSS text tty can read; see colorText. A mix or relative color css leaves
 * unresolved, from `currentcolor` with no text color known, follows the text's color.
 */
function valueColorText(value: CssValue): string {
	if (value.type === 'color-mix' || value.type === 'color-function') {
		return 'currentcolor';
	}
	return value.type === 'color' && value.space === 'srgb' && !value.legacy
		? rgbText(srgbChannels(value))
		: uaAccentFallback(serializeValue(value));
}

/**
 * An element's outline, from `outline-style`, `outline-width`, `outline-color` and `outline-offset`. The width is a
 * line weight, scaled to cells as a border's is, but any visible outline is at least one cell wide: a ring can't be
 * thinner, so `thin`, `medium` and `thick` all draw one cell. The offset is a length, read as cells as padding is,
 * and may be negative. `auto` draws solid, as a focus ring. Every style draws solid lines, as wide borders do.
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
	const offset = signedLengthPx(style, 'outline-offset');
	return {
		width: {
			across: Math.max(1, Math.round(px / CELL.width)),
			down: Math.max(1, Math.round(px / CELL.height)),
		},
		offset: Number.isFinite(offset) ? Math.round(offset) : 0,
		// `auto`, the initial color, is the text color here, as it is in browsers for an outline that isn't `auto`.
		color: keyword(color) === 'auto' ? 'currentcolor' : colorText(element, style, 'outline-color'),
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
 *
 * An ancestor's `overflow` clips the ring, as in browsers. tty can only clip a floating box to the clip around the
 * box it hangs from, which for an element that clips its own overflow is the element's own clip, and that would hide
 * the ring outside it; so the ring of an element that clips itself isn't clipped at all.
 */
function* outlineOps(
	id: string,
	{ width, offset, color, radius }: Outline,
	{ clip, size }: { clip: BoxStyle['clip']; size: { width: number; height: number } | undefined },
): IterableIterator<Op> {
	// A negative offset draws inside the box. However far in, the ring stays at least twice its width on each
	// axis, as CSS UI 4 asks, so it still draws rather than turn inside out. Until the box has a size, an inset
	// ring stops at its edge.
	const inset = (out: number, line: number, cells: number | undefined): number =>
		out >= 0 ? out : cells === undefined ? 0 : Math.max(out, Math.ceil(line - cells / 2));
	const across = inset(width.across + offset, width.across, size?.width);
	const down = inset(width.down + offset, width.down, size?.height);
	yield open(`${id} outline`, {
		layout: { width: grow(), height: grow() },
		floating: {
			attachTo: 'parent',
			attachPoints: { element: 'center-center', parent: 'center-center' },
			expand: { width: across, height: down },
			pointerCaptureMode: 'passthrough',
			clipTo: clip.horizontal || clip.vertical ? 'none' : 'attached-parent',
			zIndex: 1,
		},
		border: {
			top: width.down,
			right: width.across,
			bottom: width.down,
			left: width.across,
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

/** A length's used value in px, negative ones included. */
function signedLengthPx(style: ComputedStyle, property: string): number {
	const value = style.get(property);
	return value?.type === 'number' && value.unit === 'px' ? value.value : style.usedLength(property);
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
	// tty inherits color and cursor itself, so only the element's own values are read. The inherited
	// properties layout needs are resolved into them (see the Mirror in style-document.ts).
	return boxStyleOf(element, computedStyle(element, { inherit: false }));
}

/** The box style of `element`, or of one of its pseudo-elements, from that box's computed style. */
function boxStyleOf(element: Element, style: ComputedStyle): BoxStyle {
	const direction = keyword(style.get('flex-direction'))?.startsWith('column') ? 'column' : 'row';
	const cursor = keyword(style.get('cursor')) ?? 'auto';
	const color = style.get('color');
	const background = style.get('background-color');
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
		decoration: textDecoration(
			style,
			weight?.type === 'number' && weight.value >= BOLD_WEIGHT,
			colorText(element, style, 'color'),
		),
		width: sizing(style, 'width'),
		height: sizing(style, 'height'),
		clip: { horizontal: clips(style, 'overflow-x'), vertical: clips(style, 'overflow-y') },
		outline: outlineOf(element, style),
		turn: displayOf(style) === 'inline' ? undefined : linearTransform(style),
	};
}

/**
 * An element's `::before` or `::after` box, or undefined where it generates none: where no rule gives it
 * `content`, its `content` draws nothing a terminal can, or it doesn't display.
 */
function generated(element: Element, pseudo: GeneratedPseudo): Generated | undefined {
	const style = computedStyle(element, { pseudo, inherit: false });
	if (!style) {
		return undefined;
	}
	const content = contentText(style.get('content'));
	if (content === undefined || content === '') {
		return undefined;
	}
	const box = boxStyleOf(element, style);
	return box.display === 'none' ? undefined : { pseudo, style: box, content };
}

/** An element's children, with its `::before` box first and its `::after` box last. */
function* withGenerated(
	children: Iterator<Node, undefined>,
	before: Generated | undefined,
	after: Generated | undefined,
): Iterator<Node | Generated, undefined> {
	if (before) {
		yield before;
	}
	for (let next = children.next(); !next.done; next = children.next()) {
		yield next.value;
	}
	if (after) {
		yield after;
	}
}

function isGenerated(child: Node | Generated): child is Generated {
	return (child as Partial<Generated>).pseudo !== undefined;
}

/** Whether every rendered child of `element` is text, so its own text is all it draws. */
function holdsOnlyText(element: Element): boolean {
	for (const child of renderedChildNodes(element)) {
		if (!(child instanceof Text)) {
			return false;
		}
	}
	return true;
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
	if (value?.type === 'color-function') {
		// A relative color from `currentcolor` with no text color to resolve it against, which tty can't
		// read: it takes the terminal's own foreground, as an unresolved mix does.
		return property === 'color' ? '' : 'currentcolor';
	}
	if (value?.type === 'color' && value.space === 'srgb' && !value.legacy) {
		return rgbText(srgbChannels(value));
	}
	const serialized = uaAccentFallback(style.getPropertyValue(property));
	return paletteKeywordOf(element.ownerDocument, serialized) ?? serialized;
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

/**
 * A control part's text and color, from its pseudo-element's style: its `content` strings, before any alternative
 * text after `/`. None where no rule styles it, its `content` is `none` or `normal`, or it doesn't display.
 */
function partStyle(element: Element, pseudo: ControlPart): PartStyle | undefined {
	const style = computedStyle(element, { pseudo });
	if (!style || keyword(style.get('display')) === 'none') {
		return undefined;
	}
	const content = contentText(style.get('content'));
	if (content === undefined) {
		return undefined;
	}
	// The control's own color already paints its content, so only a different one is passed on.
	const color = colorText(element, style, 'color');
	const own = colorText(element, computedStyle(element), 'color');
	return { text: content, ...(color && color !== own ? { color } : {}) };
}

/**
 * The text a `content` value draws: its strings, up to an alternative text after `/`. Content with anything but
 * strings before the `/`, such as a counter, draws nothing.
 */
function contentText(value: CssValue | undefined): string | undefined {
	if (value?.type === 'string') {
		return value.value;
	}
	if (value?.type !== 'list') {
		return undefined;
	}
	let drawn = '';
	for (const item of value.items) {
		if (item.type === 'delim' && item.value === '/') {
			break;
		}
		if (item.type !== 'string') {
			return undefined;
		}
		drawn += item.value;
	}
	return drawn;
}

/**
 * css leaves the accent system colors unresolved when the accent is `currentcolor` and no text color is known,
 * which tty can't read, so they take the UA accent's.
 */
function uaAccentFallback(color: string): string {
	return color === 'accentcolor' ? UA_ACCENT : color === 'accentcolortext' ? UA_ACCENT_TEXT : color;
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
			return color === undefined ? unresolved : serializeValue(color);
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
