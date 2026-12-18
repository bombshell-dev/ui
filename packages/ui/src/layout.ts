/* oxlint-disable bombshell-dev/max-params -- Layout helpers pass the element and rendering context explicitly. */
import { close, open, text, type Op, type RenderInfo } from '@bomb.sh/tty';
import { Element, Text, type Node } from './dom.ts';
import { compile } from './css-select.ts';
import { StyleDeclaration, type CursorValue, type StyleValues } from './style.ts';
import { stylesheet } from './user-agent.css.ts';

type TTYContainerOptions = NonNullable<Parameters<typeof open>[1]>;
type TTYTextOptions = NonNullable<Parameters<typeof text>[1]>;
type TTYPointerShape = NonNullable<TTYContainerOptions['cursor']>;

/** TTY's underline text attribute (renderer-spec §12.2). */
const UNDERLINE = 0x08;

interface LayoutOptions {
	changes?: ReadonlySet<Node>;
	info?: RenderInfo;
}

export class Layout {
	#lastIdNumber = 0;
	#stableIds = new WeakMap<Element, string>();
	#styles = new WeakMap<Element, StyleValues>();
	/** The text attributes each container was opened with, from its own and its ancestors' decorations. */
	#attrs = new WeakMap<Element, number>();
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
				yield text(content, ttyTextOptions(style, textAttrs(style, 0)));
			}
			return;
		}

		const replay = this.#replay(element, 0, options);
		if (replay) {
			yield replay;
			return;
		}

		// Decorations propagate to the text of every descendant, so each open container carries its attributes.
		const stack = [element.childNodes[Symbol.iterator]()];
		const attrs = [textAttrs(style, 0)];
		try {
			yield this.#open(element, style, attrs[0]!);
			let content = '';
			while (stack.length > 0) {
				const next = stack[stack.length - 1]!.next();
				const inherited = attrs[attrs.length - 1]!;
				if (next.done) {
					if (content !== '') {
						yield text(content, attrsOption(inherited));
						content = '';
					}
					stack.pop();
					attrs.pop();
					yield close();
					continue;
				}
				const child = next.value;
				if (child instanceof Text) {
					content += child.data;
				} else if (child instanceof Element && isRendered(child)) {
					if (content !== '') {
						yield text(content, attrsOption(inherited));
						content = '';
					}
					const childStyle = this.#style(child, options);
					if (childStyle.display.value === 'inline') {
						const inlineContent = collectInlineText(child);
						if (inlineContent !== '') {
							yield text(
								inlineContent,
								ttyTextOptions(childStyle, textAttrs(childStyle, inherited)),
							);
						}
					} else {
						const childReplay = this.#replay(child, inherited, options);
						if (childReplay) {
							yield childReplay;
						} else {
							const childAttrs = textAttrs(childStyle, inherited);
							stack.push(child.childNodes[Symbol.iterator]());
							attrs.push(childAttrs);
							yield this.#open(child, childStyle, childAttrs);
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
	 * The innermost rendered box at cell (`x`, `y`) in the frame `info` describes. Inline
	 * elements are laid out as text inside their box, so a point over one resolves to that box.
	 */
	elementFromPoint(x: number, y: number, info: RenderInfo): Element | null {
		let hit: Element | null = null;
		const stack: Element[] = [this.#root];
		while (stack.length > 0) {
			const element = stack.pop()!;
			const id = this.#stableIds.get(element);
			const bounds = id === undefined ? undefined : info.get(id)?.bounds;
			if (
				bounds &&
				x >= bounds.x &&
				y >= bounds.y &&
				x < bounds.x + bounds.width &&
				y < bounds.y + bounds.height
			) {
				// Later boxes in document order paint over earlier ones and their ancestors.
				hit = element;
			}
			// `children` filters `childNodes` on every index, so walk the nodes directly.
			const nodes = element.childNodes;
			for (let index = nodes.length - 1; index >= 0; index--) {
				const child = nodes[index];
				if (child instanceof Element && isRendered(child)) {
					stack.push(child);
				}
			}
		}
		return hit;
	}

	#replay(element: Element, inherited: number, { changes, info }: LayoutOptions): Op | undefined {
		if (!changes || changes.has(element) || !info) return;
		// A replay keeps the attributes its text was packed with, so a changed ancestor decoration re-lays it out.
		const style = this.#styles.get(element);
		if (style === undefined || this.#attrs.get(element) !== textAttrs(style, inherited)) return;
		const id = this.#stableIds.get(element);
		return id ? info.get(id)?.replay : undefined;
	}

	/** Unchanged elements keep the style they were last opened with. */
	#style(element: Element, { changes }: LayoutOptions): StyleValues {
		const cached = changes?.has(element) ? undefined : this.#styles.get(element);
		return cached ?? computeStyle(element);
	}

	#open(element: Element, style: StyleValues, attrs: number): Op {
		let stableId = this.#stableIds.get(element);
		if (!stableId) {
			stableId = `${element.nodeName}: ${this.#lastIdNumber++}`;
			this.#stableIds.set(element, stableId);
		}
		this.#styles.set(element, style);
		this.#attrs.set(element, attrs);
		return open(stableId, ttyContainerOptions(style));
	}
}

// Elements the UA stylesheet hides with `display: none` that can hold text.
const UNRENDERED_HTML_ELEMENTS = new Set(['head', 'title']);

function isRendered(element: Element): boolean {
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

/**
 * Map a layout container element's styles to TTY options. The mapping is
 * sparse so that even though we have a completely known computed style,
 * we only send through to WASM enough information to render.
 */
function ttyContainerOptions(style: StyleValues): TTYContainerOptions {
	const props: TTYContainerOptions = {};
	if (style.color.value !== 'currentColor') {
		props.color = style.color.representation;
	}
	const layout: NonNullable<typeof props.layout> = {};
	if (style.flexDirection.value === 'column') {
		layout.direction = 'ttb';
	}
	if (style.gap.value !== 0) {
		layout.gap = style.gap.value;
	}

	const top = style.paddingTop.value;
	const right = style.paddingRight.value;
	const bottom = style.paddingBottom.value;
	const left = style.paddingLeft.value;
	const borderTop = style.borderTopWidth.value;
	const borderRight = style.borderRightWidth.value;
	const borderBottom = style.borderBottomWidth.value;
	const borderLeft = style.borderLeftWidth.value;
	if (
		style.borderStyle.value === 'solid' &&
		(borderTop || borderRight || borderBottom || borderLeft)
	) {
		props.border = {};
		if (style.borderColor.value !== 'currentColor') {
			props.border.color = style.borderColor.representation;
		}
		if (borderTop !== 0) {
			props.border.top = borderTop;
		}
		if (borderRight !== 0) {
			props.border.right = borderRight;
		}
		if (borderBottom !== 0) {
			props.border.bottom = borderBottom;
		}
		if (borderLeft !== 0) {
			props.border.left = borderLeft;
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

function ttyTextOptions(style: StyleValues, attrs: number): TTYTextOptions {
	const options = attrsOption(attrs);
	if (style.color.value !== 'currentColor') {
		options.color = style.color.representation;
	}
	return options;
}

/** The text attributes for an element's text: its own decoration added to those its ancestors propagate. */
function textAttrs(style: StyleValues, inherited: number): number {
	return style.textDecorationLine.value === 'underline' ? inherited | UNDERLINE : inherited;
}

/** Leaves `attrs` out when it is 0, so plain text packs as it did before. */
function attrsOption(attrs: number): TTYTextOptions {
	return attrs === 0 ? {} : { attrs };
}

function computeStyle(element: Element): StyleValues {
	return { ...DEFAULTS, ...userAgentStyles(element), ...element.style.values };
}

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
	cursor: { value: 'auto', representation: 'auto' },
	textDecorationLine: { value: 'none', representation: 'none' },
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
