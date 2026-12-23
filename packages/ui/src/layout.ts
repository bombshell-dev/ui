/* oxlint-disable bombshell-dev/max-params -- Layout helpers pass the element and rendering context explicitly. */
import {
	close,
	fixed,
	grow,
	open,
	text,
	type BorderSide,
	type Op,
	type RenderInfo,
} from '@bomb.sh/tty';
import { convert, parse } from 'hueful';
import { asciiLowercase } from './ascii.ts';
import { paintControl, type ControlPaint } from './controls.ts';
import { Element, HTMLInputElement, Text, type Node } from './dom.ts';
import { compile } from './css-select.ts';
import {
	CELL_HEIGHT,
	CELL_WIDTH,
	StyleDeclaration,
	type CursorValue,
	type StyleValues,
} from './style.ts';
import { stylesheet } from './user-agent.css.ts';

type TTYContainerOptions = NonNullable<Parameters<typeof open>[1]>;
type TTYTextOptions = NonNullable<Parameters<typeof text>[1]>;
type TTYPointerShape = NonNullable<TTYContainerOptions['cursor']>;

/** The lines and weight a box propagates to the text inside it; `attrs` holds strike and bold. */
type Decoration = Readonly<Pick<TTYTextOptions, 'underline' | 'underlineColor' | 'attrs'>>;

const NO_DECORATION: Decoration = Object.freeze({});

interface LayoutOptions {
	changes?: ReadonlySet<Node>;
	info?: RenderInfo;
}

export class Layout {
	#lastIdNumber = 0;
	#stableIds = new WeakMap<Element, string>();
	#styles = new WeakMap<Element, StyleValues>();
	/** The inherited accent and text colors each element was last opened with. */
	#inherited = new WeakMap<Element, Inherited>();
	/** The decoration each container was opened with, from its own and its ancestors' styles. */
	#decorations = new WeakMap<Element, Decoration>();
	#root: Element;

	constructor(root: Element) {
		this.#root = root;
	}

	/** Serialize the root to TTY Ops, replaying subtrees absent from changes. */
	*layout(options: LayoutOptions = {}): IterableIterator<Op> {
		const element = this.#root;
		const style = computeStyle(element);
		if (style.display.value === 'inline') {
			const content = collectInlineText(element);
			if (content !== '') {
				yield text(content, ttyTextOptions(style, textDecoration(style, NO_DECORATION)));
			}
			return;
		}

		const accent = resolveAccent(style, inheritedAccent(element));
		const color = resolveColor(style, inheritedColor(element));
		const decoration = textDecoration(style, NO_DECORATION);
		const replay = this.#replay(element, options, { accent, color }, decoration);
		if (replay) {
			yield replay;
			return;
		}

		const control = paintControl(element, {
			accent,
			colored: style.color !== DEFAULTS.color,
			placeholder: subtle(color),
		});
		// Decorations propagate to the text of every descendant, so each open container carries its own.
		const stack: Frame[] = [
			{
				element,
				block: style.display.value === 'block',
				line: false,
				lines: 0,
				nodes: control ? NO_CHILDREN : element.childNodes[Symbol.iterator](),
				accent,
				color,
				decoration,
			},
		];
		try {
			yield this.#open(element, style, {
				control,
				inherited: { accent, color },
				decoration,
			});
			if (control) {
				yield* this.#paint(element, control, textDecoration(style, NO_DECORATION));
			}
			let content = '';
			while (stack.length > 0) {
				const parent = stack[stack.length - 1]!;
				const next = parent.nodes.next();
				if (next.done) {
					if (!isWhitespaceOnly(content)) {
						yield* this.#lineBox(parent, true);
						yield text(content, { ...parent.decoration });
					}
					content = '';
					yield* this.#lineBox(parent, false);
					stack.pop();
					yield close();
					continue;
				}
				const child = next.value;
				if (child instanceof Text) {
					content += child.data;
				} else if (child instanceof Element && isRendered(child)) {
					if (!isWhitespaceOnly(content)) {
						yield* this.#lineBox(parent, true);
						yield text(content, { ...parent.decoration });
					}
					content = '';
					const childStyle = this.#style(child, options);
					yield* this.#lineBox(parent, isInlineLevel(child, childStyle));
					if (childStyle.display.value === 'inline') {
						const inlineContent = collectInlineText(child);
						if (inlineContent !== '') {
							yield text(
								inlineContent,
								ttyTextOptions(childStyle, textDecoration(childStyle, parent.decoration)),
							);
						}
					} else {
						const childAccent = resolveAccent(childStyle, parent.accent);
						const childColor = resolveColor(childStyle, parent.color);
						const childInherited = { accent: childAccent, color: childColor };
						const childDecoration = textDecoration(childStyle, parent.decoration);
						const childReplay = this.#replay(child, options, childInherited, childDecoration);
						if (childReplay) {
							yield childReplay;
						} else {
							const childControl = paintControl(child, {
								accent: childAccent,
								colored: childStyle.color !== DEFAULTS.color,
								placeholder: subtle(childColor),
							});
							stack.push({
								element: child,
								block: childStyle.display.value === 'block',
								line: false,
								lines: 0,
								nodes: childControl ? NO_CHILDREN : child.childNodes[Symbol.iterator](),
								accent: childAccent,
								color: childColor,
								decoration: childDecoration,
							});
							yield this.#open(child, childStyle, {
								control: childControl,
								inherited: childInherited,
								decoration: childDecoration,
							});
							if (childControl) {
								yield* this.#paint(child, childControl, textDecoration(childStyle, NO_DECORATION));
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
	 * Opens or closes the anonymous line box a block box wraps each run of inline-level content
	 * in, so text and inline boxes flow along a row instead of stacking.
	 * https://drafts.csswg.org/css2/#anonymous-block-level
	 */
	*#lineBox(frame: Frame, inline: boolean): IterableIterator<Op> {
		if (!frame.block || frame.line === inline) {
			return;
		}
		frame.line = inline;
		if (inline) {
			yield open(`${this.#stableIds.get(frame.element)} line ${frame.lines++}`, {
				layout: { direction: 'ltr', width: grow() },
			});
		} else {
			yield close();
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

	/**
	 * A subtree replays only if it is unchanged and inherits the colors and decoration it was
	 * painted with, since its text was packed with them.
	 */
	#replay(
		element: Element,
		{ changes, info }: LayoutOptions,
		inherited: Inherited,
		decoration: Decoration,
	): Op | undefined {
		if (!changes || changes.has(element) || !info) {
			return;
		}
		const painted = this.#inherited.get(element);
		if (painted === undefined || painted.accent !== inherited.accent) {
			return;
		}
		// tty resolves an inherited text color itself, even in a replay, so it matters only where a
		// text control's placeholder was painted in it.
		if (painted.color !== inherited.color && hasTextControl(element)) {
			return;
		}
		const opened = this.#decorations.get(element);
		if (opened === undefined || !sameDecoration(opened, decoration)) {
			return;
		}
		const id = this.#stableIds.get(element);
		return id ? info.get(id)?.replay : undefined;
	}

	/** Unchanged elements keep the style they were last opened with. */
	#style(element: Element, { changes }: LayoutOptions): StyleValues {
		const cached = changes?.has(element) ? undefined : this.#styles.get(element);
		return cached ?? computeStyle(element);
	}

	#open(
		element: Element,
		style: StyleValues,
		{
			control,
			inherited,
			decoration,
		}: { control?: ControlPaint; inherited: Inherited; decoration: Decoration },
	): Op {
		let stableId = this.#stableIds.get(element);
		if (!stableId) {
			stableId = `${element.nodeName}: ${this.#lastIdNumber++}`;
			this.#stableIds.set(element, stableId);
		}
		this.#styles.set(element, style);
		this.#inherited.set(element, inherited);
		this.#decorations.set(element, decoration);
		const props = ttyContainerOptions(style);
		if (control) {
			// Controls clip what overflows their default size, as a browser's native widgets do.
			// The default size is the content box, so padding and borders add to it.
			const [horizontal, vertical] = boxEdges(style);
			props.layout = {
				...props.layout,
				width: fixed(control.width + horizontal),
				height: fixed(control.height + vertical),
			};
			// A horizontal clip lets text run past the box instead of wrapping, so wrapping
			// controls clip only what overflows downward.
			props.clip = control.wraps ? { vertical: true } : { horizontal: true, vertical: true };
		}
		// The root element fills the viewport, as in a browser, so every cell has a box under it.
		if (element === element.ownerDocument.documentElement) {
			props.layout = { ...props.layout, width: grow(), height: grow() };
		}
		return open(stableId, props);
	}

	/**
	 * The ops a control paints inside the box `#open` gave it. A text control's own decoration
	 * underlines or strikes through its text; like a browser's atomic inline, it takes none from
	 * its ancestors.
	 */
	*#paint(element: Element, control: ControlPaint, decoration: Decoration): IterableIterator<Op> {
		if (control.decorated && decoration !== NO_DECORATION) {
			for (const op of control.content) {
				if (!('content' in op)) {
					yield op;
					continue;
				}
				// Strike adds to the text's own attributes, such as a placeholder's dim.
				const attrs = (decoration.attrs ?? 0) | (op.attrs ?? 0);
				yield { ...decoration, ...op, ...(attrs === 0 ? {} : { attrs }) };
			}
		} else {
			yield* control.content;
		}
		if (control.corner !== undefined) {
			yield open(`${this.#stableIds.get(element)} corner`, {
				floating: {
					attachTo: 'parent',
					attachPoints: { element: 'right-bottom', parent: 'right-bottom' },
				},
			});
			yield text(control.corner);
			yield close();
		}
	}
}

/** The user agent's accent, which `accent-color: auto` and `AccentColor` resolve to. */
const UA_ACCENT = '-ansi-cyan';
/** Text drawn on the user agent's accent, which `AccentColorText` resolves to. */
const UA_ACCENT_TEXT = '-ansi-black';

/** The TTY color for a computed color, resolving the accent system colors to the palette. */
function ttyColor({ value, representation }: StyleValues['color']): string {
	return value === 'accentcolor'
		? UA_ACCENT
		: value === 'accentcolortext'
			? UA_ACCENT_TEXT
			: representation;
}

/**
 * `accent-color` is inherited: an element that doesn't declare it takes its parent's.
 * Undeclared, its computed style holds the shared default.
 */
function resolveAccent(style: StyleValues, inherited: string): string {
	const accentColor = style.accentColor;
	if (accentColor === DEFAULTS.accentColor) {
		return inherited;
	}
	return accentColor.value === 'auto' ? UA_ACCENT : ttyColor(accentColor as StyleValues['color']);
}

/** `color` is inherited: an element that doesn't declare it takes its parent's TTY color. */
function resolveColor(style: StyleValues, inherited: string): string {
	return style.color === DEFAULTS.color ? inherited : ttyColor(style.color);
}

/** The color an element inherits from its ancestors outside the layout root. */
function inheritedColor(element: Element): string {
	const ancestors: Element[] = [];
	for (let parent = element.parentElement; parent; parent = parent.parentElement) {
		ancestors.unshift(parent);
	}
	return ancestors.reduce(
		(color, ancestor) => resolveColor(computeStyle(ancestor), color),
		'currentColor',
	);
}

/** The colors an element inherits from its ancestors. */
interface Inherited {
	accent: string;
	color: string;
}

function hasTextControl(element: Element): boolean {
	return element.matches(TEXT_CONTROLS) || element.querySelector(TEXT_CONTROLS) !== null;
}

const TEXT_CONTROLS = 'input, textarea';

/** How much of its own color subtle text, such as a placeholder, keeps. */
const SUBTLE_WEIGHT = 0.5;

/**
 * Subtle text: `color` mixed halfway into a dark terminal background. Released tty drops alpha
 * from text colors, so the mix happens here, against an assumed background, until tty composites.
 * Only an sRGB-convertible color mixes; terminal palette and default colors return undefined.
 */
function subtle(color: string): string | undefined {
	const parsed = parse(color);
	if (parsed === null) {
		return undefined;
	}
	const [r, g, b] = convert(parsed.space, 'rgb', parsed.value as never);
	const mix = (channel: number): number =>
		Math.round(DARK_BACKGROUND + (channel - DARK_BACKGROUND) * SUBTLE_WEIGHT);
	return `rgb(${mix(r)} ${mix(g)} ${mix(b)})`;
}

/** The gray level of the dark terminal background opaque mixes assume. */
const DARK_BACKGROUND = 30;

/** The accent an element inherits from its ancestors outside the layout root. */
function inheritedAccent(element: Element): string {
	const ancestors: Element[] = [];
	for (let parent = element.parentElement; parent; parent = parent.parentElement) {
		ancestors.unshift(parent);
	}
	return ancestors.reduce(
		(accent, ancestor) => resolveAccent(computeStyle(ancestor), accent),
		UA_ACCENT,
	);
}

/** The cells padding and borders take up across and down an element's box. */
function boxEdges(style: StyleValues): [number, number] {
	const bordered = style.borderStyle.value !== 'none';
	// A thin top or bottom border is a line that takes no space; a thin left or right takes a cell.
	const border = ({ value }: { value: number | 'thin' }, horizontal = false): number =>
		!bordered ? 0 : value !== 'thin' ? value : horizontal ? 0 : 1;
	return [
		columns(style.paddingLeft.value) +
			columns(style.paddingRight.value) +
			border(style.borderLeftWidth) +
			border(style.borderRightWidth),
		rows(style.paddingTop.value) +
			rows(style.paddingBottom.value) +
			border(style.borderTopWidth, true) +
			border(style.borderBottomWidth, true),
	];
}

// Elements the UA stylesheet hides with `display: none` that can hold text.
const UNRENDERED_HTML_ELEMENTS = new Set(['head', 'title', 'noscript']);

const NO_CHILDREN: Iterator<Node> = [][Symbol.iterator]();

interface Frame {
	element: Element;
	/** Whether the element is a block box, which wraps runs of inline content in line boxes. */
	block: boolean;
	/** Whether a line box is open. */
	line: boolean;
	/** Line boxes opened so far, for their ids. */
	lines: number;
	nodes: Iterator<Node>;
	accent: string;
	color: string;
	decoration: Decoration;
}

/** Form controls and images are inline-level boxes (inline-block) that sit in a line with text. */
const INLINE_BLOCK_ELEMENTS = new Set(['input', 'button', 'select', 'textarea', 'img']);

function isInlineLevel(element: Element, style: StyleValues): boolean {
	return (
		style.display.value === 'inline' ||
		(element.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
			INLINE_BLOCK_ELEMENTS.has(element.localName))
	);
}

function isRendered(element: Element): boolean {
	// A terminal can't paint SVG, so its text (`<title>`, `<text>`) isn't laid out either.
	if (element.namespaceURI === 'http://www.w3.org/2000/svg') {
		return false;
	}
	if (element instanceof HTMLInputElement) {
		return element.type !== 'hidden';
	}
	return !(
		element.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
		UNRENDERED_HTML_ELEMENTS.has(element.localName)
	);
}

/** Inline elements collect descendant text using the outer element's styles. */
function collectInlineText(element: Element): string {
	let content = '';
	const stack = [element.childNodes[Symbol.iterator]()];
	while (stack.length > 0) {
		const next = stack[stack.length - 1]!.next();
		if (next.done) {
			stack.pop();
		} else if (next.value instanceof Text) {
			content += next.value.data;
		} else if (next.value instanceof Element && isRendered(next.value)) {
			stack.push(next.value.childNodes[Symbol.iterator]());
		}
	}
	return content;
}

// TTY takes whole cells for padding and gap until https://github.com/bombshell-dev/tty/issues/201 lands.
// Half a cell rounds down, as in TTY's own cell coverage.

/** CSS px across as the nearest whole number of columns. */
function columns(px: number): number {
	return Math.ceil(px / CELL_WIDTH - 0.5);
}

/** CSS px down as the nearest whole number of rows. */
function rows(px: number): number {
	return Math.ceil(px / CELL_HEIGHT - 0.5);
}

/**
 * Map a layout container element's styles to TTY options. The mapping is
 * sparse so that even though we have a completely known computed style,
 * we only send through to WASM enough information to render.
 */
function ttyContainerOptions(style: StyleValues): TTYContainerOptions {
	const props: TTYContainerOptions = {};
	if (style.color.value !== 'currentColor') {
		props.color = ttyColor(style.color);
	}
	if (hasBackground(style)) {
		props.bg = ttyColor(style.backgroundColor);
	}
	const layout: NonNullable<typeof props.layout> = {};
	// A block box stacks its children, like a column flex box; its inline content sits in
	// anonymous line boxes the layout opens (see #lineBox).
	if (style.flexDirection.value === 'column' || style.display.value === 'block') {
		layout.direction = 'ttb';
	}
	const gap =
		style.flexDirection.value === 'column' || style.display.value === 'block'
			? rows(style.gap.value)
			: columns(style.gap.value);
	if (gap !== 0) {
		layout.gap = gap;
	}

	const top = rows(style.paddingTop.value);
	const right = columns(style.paddingRight.value);
	const bottom = rows(style.paddingBottom.value);
	const left = columns(style.paddingLeft.value);
	const borderTop = style.borderTopWidth.value;
	const borderRight = style.borderRightWidth.value;
	const borderBottom = style.borderBottomWidth.value;
	const borderLeft = style.borderLeftWidth.value;
	const borderStyle = style.borderStyle.value;
	if (borderStyle !== 'none' && (borderTop || borderRight || borderBottom || borderLeft)) {
		props.border = {};
		if (style.borderColor.value !== 'currentColor') {
			props.border.color = ttyColor(style.borderColor);
		}
		// tty draws a thin side itself, in the border's style where the line can take one.
		const side = (width: number | 'thin'): BorderSide =>
			width === 'thin' && borderStyle !== 'solid' ? { width, style: borderStyle } : width;
		if (borderTop !== 0) {
			props.border.top = side(borderTop);
		}
		if (borderRight !== 0) {
			props.border.right = side(borderRight);
		}
		if (borderBottom !== 0) {
			props.border.bottom = side(borderBottom);
		}
		if (borderLeft !== 0) {
			props.border.left = side(borderLeft);
		}
	}

	if (top || right || bottom || left) {
		layout.padding = {};
		if (top !== 0) {
			layout.padding.top = top;
		}
		if (right !== 0) {
			layout.padding.right = right;
		}
		if (bottom !== 0) {
			layout.padding.bottom = bottom;
		}
		if (left !== 0) {
			layout.padding.left = left;
		}
	}
	const cursor = POINTER_SHAPES[style.cursor.value];
	if (cursor !== undefined) {
		props.cursor = cursor;
	}
	// Even an empty layout object makes TTY pack the entire layout block.
	if (Object.keys(layout).length > 0) {
		props.layout = layout;
	}
	return props;
}

/**
 * TTY pointer shapes for each cursor keyword. `auto` sends nothing, so the
 * pointer shape of the nearest ancestor with one shows through; keywords TTY
 * lacks fall back to their closest shape.
 */
const POINTER_SHAPES: Record<CursorValue, TTYPointerShape | undefined> = {
	auto: undefined,
	default: 'default',
	none: 'none',
	'context-menu': 'context-menu',
	help: 'help',
	pointer: 'pointer',
	progress: 'progress',
	wait: 'wait',
	cell: 'cell',
	crosshair: 'crosshair',
	text: 'text',
	'vertical-text': 'vertical-text',
	alias: 'alias',
	copy: 'copy',
	move: 'move',
	'no-drop': 'no-drop',
	'not-allowed': 'not-allowed',
	grab: 'grab',
	grabbing: 'grabbing',
	'e-resize': 'e-resize',
	'n-resize': 'n-resize',
	'ne-resize': 'ne-resize',
	'nw-resize': 'nw-resize',
	's-resize': 's-resize',
	'se-resize': 'se-resize',
	'sw-resize': 'sw-resize',
	'w-resize': 'w-resize',
	'ew-resize': 'ew-resize',
	'ns-resize': 'ns-resize',
	'nesw-resize': 'nesw-resize',
	'nwse-resize': 'nwse-resize',
	'col-resize': 'ew-resize',
	'row-resize': 'ns-resize',
	'all-scroll': 'move',
	'zoom-in': 'zoom-in',
	'zoom-out': 'zoom-out',
};

function ttyTextOptions(style: StyleValues, decoration: Decoration): TTYTextOptions {
	const props: TTYTextOptions = { ...decoration };
	if (style.color.value !== 'currentColor') {
		props.color = ttyColor(style.color);
	}
	if (hasBackground(style)) {
		props.bg = ttyColor(style.backgroundColor);
	}
	return props;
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
 * cannot remove a propagated line. A `currentColor` underline follows the text's color; a
 * terminal draws a line-through in the text's color only, so the style and color are the
 * underline's alone.
 */
function textDecoration(style: StyleValues, inherited: Decoration): Decoration {
	const lines = style.textDecorationLine.value;
	const inheritedAttrs = inherited.attrs ?? 0;
	// `font-weight` is inherited: an element that doesn't declare one keeps its parent's.
	const bold =
		style.fontWeight === DEFAULTS.fontWeight
			? inheritedAttrs & ATTR_BOLD
			: style.fontWeight.value >= BOLD_WEIGHT
				? ATTR_BOLD
				: 0;
	if (!lines.underline && !lines.lineThrough && bold === (inheritedAttrs & ATTR_BOLD)) {
		return inherited;
	}
	const decoration: { -readonly [K in keyof Decoration]: Decoration[K] } = {};
	const color = style.textDecorationColor;
	// A transparent underline draws nothing (tty hides it too), but CSS still draws the
	// ancestors' underlines beneath it. A text carries one underline, so the nearest
	// visible one wins.
	if (lines.underline && !isTransparent(color.value)) {
		decoration.underline = style.textDecorationStyle.value;
		if (color.value !== 'currentColor') {
			decoration.underlineColor = ttyColor(color);
		}
	} else if (inherited.underline !== undefined) {
		decoration.underline = inherited.underline;
		if (inherited.underlineColor !== undefined) {
			decoration.underlineColor = inherited.underlineColor;
		}
	}
	const attrs = (lines.lineThrough ? ATTR_STRIKE : inheritedAttrs & ATTR_STRIKE) | bold;
	if (attrs !== 0) {
		decoration.attrs = attrs;
	}
	return decoration;
}

function isTransparent(color: StyleValues['textDecorationColor']['value']): boolean {
	// currentColor and system colors are opaque.
	if (typeof color === 'string') {
		return false;
	}
	return convert(color.space, 'rgb', color.value as never)[3] === 0;
}

function sameDecoration(a: Decoration, b: Decoration): boolean {
	return (
		a.underline === b.underline && a.underlineColor === b.underlineColor && a.attrs === b.attrs
	);
}

/** `transparent`, the initial value, paints nothing, so it isn't sent. */
function hasBackground(style: StyleValues): boolean {
	return asciiLowercase(style.backgroundColor.representation) !== 'transparent';
}

function computeStyle(element: Element): StyleValues {
	return { ...DEFAULTS, ...userAgentStyles(element), ...element.style.values };
}

const TRANSPARENT = parse('transparent')!;

/** Defaults are shared, so they must never be mutated. */
const DEFAULTS = Object.freeze<StyleValues>({
	color: { value: 'currentColor', representation: 'currentColor' },
	display: { value: 'flex', representation: 'flex' },
	flexDirection: { value: 'row', representation: 'row' },
	gap: { value: 0, representation: '0px' },
	paddingTop: { value: 0, representation: '0px' },
	paddingRight: { value: 0, representation: '0px' },
	paddingBottom: { value: 0, representation: '0px' },
	paddingLeft: { value: 0, representation: '0px' },
	borderStyle: { value: 'none', representation: 'none' },
	borderTopWidth: { value: 1, representation: '1px' },
	borderRightWidth: { value: 1, representation: '1px' },
	borderBottomWidth: { value: 1, representation: '1px' },
	borderLeftWidth: { value: 1, representation: '1px' },
	borderColor: { value: 'currentColor', representation: 'currentColor' },
	backgroundColor: { value: TRANSPARENT, representation: 'transparent' },
	accentColor: { value: 'auto', representation: 'auto' },
	cursor: { value: 'auto', representation: 'auto' },
	fontWeight: { value: 400, representation: 'normal' },
	textDecorationLine: {
		value: Object.freeze({ underline: false, overline: false, lineThrough: false, blink: false }),
		representation: 'none',
	},
	textDecorationStyle: { value: 'solid', representation: 'solid' },
	textDecorationColor: { value: 'currentColor', representation: 'currentColor' },
});

interface UserAgentRule {
	matches: (node: Node) => boolean;
	values: Readonly<Partial<StyleValues>>;
}

/** User-agent rules grouped by the tag name their selector starts with, so an element only checks its own. */
const USER_AGENT_RULES = new Map<string, UserAgentRule[]>();

for (const [selector, cssText] of Object.entries(stylesheet)) {
	const tag = /^[a-z][a-z0-9-]*/.exec(selector)?.[0];
	if (tag === undefined) {
		throw new DOMException(
			`User-agent selector must start with a tag name: ${selector}`,
			'SyntaxError',
		);
	}
	const declaration = new StyleDeclaration();
	declaration.cssText = cssText;
	const rules = USER_AGENT_RULES.get(tag) ?? [];
	rules.push({ matches: compile(selector), values: declaration.values });
	USER_AGENT_RULES.set(tag, rules);
}

const NO_STYLES: Readonly<Partial<StyleValues>> = Object.freeze({});

/** The merged values of the user-agent rules that match an HTML element. */
function userAgentStyles(element: Element): Readonly<Partial<StyleValues>> {
	const rules = USER_AGENT_RULES.get(element.localName);
	if (rules === undefined || element.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
		return NO_STYLES;
	}
	const values: Partial<StyleValues> = {};
	for (const rule of rules) {
		if (rule.matches(element)) {
			Object.assign(values, rule.values);
		}
	}
	return values;
}

/**
 * A run of text between a box's children that is only ASCII whitespace. Every box lays out as a
 * flex container, and a flex container drops such runs instead of making them items (CSS Flexbox §4).
 */
function isWhitespaceOnly(content: string): boolean {
	return /^[\t\n\f\r ]*$/.test(content);
}
