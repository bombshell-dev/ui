/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
import {
	type ComputedStyle,
	type CssValue,
	type Declaration,
	type PseudoElement,
	type SystemColor,
	PROPERTY_NAMES,
	StyleDocument,
	parseStyleAttribute,
	serializeDeclarations,
	serializeValue,
	tokenize,
} from '@bomb.sh/css';
import type { Element } from '../dom.ts';
import { asciiLowercase } from '../dom/ascii.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { StyleDeclaration } from './style.ts';
import { computedStyle, styleDocumentOf, UA_ACCENT, UA_ACCENT_TEXT } from './style-document.ts';

/**
 * `getComputedStyle(element, pseudoElement)`: a read-only, live `CSSStyleDeclaration` of the element's resolved
 * values, read from `@bomb.sh/css` each time a property is.
 * https://drafts.csswg.org/cssom/#dom-window-getcomputedstyle
 */
export function getComputedStyle(
	element: Element,
	pseudoElement?: string | null,
): StyleDeclaration {
	const pseudo = pseudoElementOf(pseudoElement);
	return new ComputedStyleDeclaration(element, pseudo);
}

/**
 * The pseudo-element a `getComputedStyle` argument names: `null` for the element itself, which is also what an
 * argument that doesn't start with a colon means, and `false` for one that starts with a colon but isn't a
 * pseudo-element css styles, whose declarations are empty. `:before` and `:after` keep their CSS 2 spelling.
 */
function pseudoElementOf(argument: string | null | undefined): PseudoElement | null | false {
	if (argument === undefined || argument === null) {
		return null;
	}
	const text = `${argument}`;
	if (!text.startsWith(':')) {
		return null;
	}
	// One pseudo-element selector, with nothing after it, escapes decoded: `::before` or `:before`.
	const tokens = [...tokenize(text)];
	const colons = tokens[1]?.type === 'colon' ? 2 : 1;
	const name = tokens[colons];
	if (tokens.length !== colons + 1 || name?.type !== 'ident') {
		return false;
	}
	const lower = asciiLowercase(name.value);
	if (colons === 1 && lower !== 'before' && lower !== 'after') {
		return false;
	}
	const pseudo = `::${lower}`;
	return (PSEUDO_ELEMENTS as readonly string[]).includes(pseudo)
		? (pseudo as PseudoElement)
		: false;
}

const PSEUDO_ELEMENTS = [
	'::before',
	'::after',
	'::placeholder',
	'::checkmark',
	'::picker-icon',
	'::-webkit-resizer',
] as const satisfies readonly PseudoElement[];

/**
 * A computed style declaration. Its list is every longhand css knows, in canonical order, while its element is
 * connected to a document with a browsing context, and empty otherwise. Each read computes afresh, so it follows
 * every change to the element, its ancestors and the document's sheets.
 */
class ComputedStyleDeclaration extends StyleDeclaration {
	readonly #element: Element;
	readonly #pseudo: PseudoElement | null | false;

	constructor(element: Element, pseudo: PseudoElement | null | false) {
		super();
		this.#element = element;
		this.#pseudo = pseudo;
	}

	override get length(): number {
		return this.#rendered() ? longhands().length : 0;
	}

	override item(index: number): string {
		return this.#rendered() ? (longhands()[index] ?? '') : '';
	}

	override getPropertyValue(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyValue requires a property name');
		}
		const name = `${property}`;
		const style = this.#style();
		if (!style) {
			return '';
		}
		if (name.startsWith('--')) {
			return style.getPropertyValue(name);
		}
		const lower = asciiLowercase(name);
		const value = resolvedValue({ element: this.#element, style }, lower);
		if (value !== undefined) {
			return serializeValue(value);
		}
		// A shorthand serializes from its longhands' resolved values, when one value can express them all.
		const parts = shorthandLonghands(lower);
		if (parts.length === 0) {
			return '';
		}
		const declarations: Declaration[] = [];
		for (const longhand of parts) {
			const part = resolvedValue({ element: this.#element, style }, longhand);
			if (part === undefined) {
				return '';
			}
			declarations.push({ property: longhand, value: part, important: false });
		}
		const text = serializeDeclarations(declarations);
		const prefix = `${lower}: `;
		return text.startsWith(prefix) && text.endsWith(';') ? text.slice(prefix.length, -1) : '';
	}

	override getPropertyPriority(_property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyPriority requires a property name');
		}
		return '';
	}

	/** A computed declaration's text is empty (CSSOM §6.6.1). */
	*[Symbol.iterator](): IterableIterator<string> {
		for (let index = 0; index < this.length; index++) {
			yield this.item(index);
		}
	}

	override get cssText(): string {
		return '';
	}

	override set cssText(_text: string) {
		throw readOnly();
	}

	override setProperty(_property: string, _value: string | null, _priority?: string | null): void {
		if (arguments.length < 2) {
			throw new TypeError('setProperty requires a property name and value');
		}
		throw readOnly();
	}

	override removeProperty(_property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('removeProperty requires a property name');
		}
		throw readOnly();
	}

	/**
	 * Whether the element has styles to resolve: it is connected, and its document has a browsing context, as one
	 * `document.implementation.createHTMLDocument()` makes doesn't.
	 */
	#rendered(): boolean {
		return (
			this.#pseudo !== false &&
			this.#element.isConnected &&
			this.#element.ownerDocument.defaultView !== null
		);
	}

	#style(): ComputedStyle | undefined {
		if (!this.#rendered()) {
			return undefined;
		}
		if (this.#pseudo === null || this.#pseudo === false) {
			return computedStyle(this.#element);
		}
		// A pseudo-element no rule styles has its initial values, and inherits from its element.
		return (
			computedStyle(this.#element, { pseudo: this.#pseudo }) ??
			unstyledPseudo(computedStyle(this.#element))
		);
	}
}

function readOnly(): DOMException {
	return new DOMException('A computed style is read-only', 'NoModificationAllowedError');
}

/**
 * The style of a pseudo-element no rule styles: its element's inherited values, and initial values otherwise. As a
 * flex or grid item, it is blockified.
 */
function unstyledPseudo(element: ComputedStyle): ComputedStyle {
	const { initial } = scratch();
	const container = element.get('display');
	const blockified =
		container?.type === 'keyword' && /^(?:inline-)?(?:flex|grid)$/.test(container.value);
	return {
		get(property: string) {
			if (property === 'display' && blockified) {
				return { type: 'keyword', value: 'block' };
			}
			return property.startsWith('--') || initial.get(property) === undefined
				? element.get(property)
				: initial.get(property);
		},
		getPropertyValue(property: string) {
			const value = this.get(property);
			return value === undefined ? '' : serializeValue(value);
		},
	} as ComputedStyle;
}

let scratchStyle: { initial: ComputedStyle; longhands: readonly string[] } | undefined;

/**
 * A css document with no sheets and one element, read without inheritance: its non-inherited longhands take their
 * initial values, and its inherited ones are undefined. Made once, on first use.
 */
function scratch(): { initial: ComputedStyle; longhands: readonly string[] } {
	if (!scratchStyle) {
		const style = new StyleDocument();
		const root = style.tree.createElement('html', HTML_NS, []);
		style.tree.insert(0, root, null);
		const canonical = (name: string): [number, string] => [name.startsWith('-') ? 1 : 0, name];
		scratchStyle = {
			initial: style.computedStyle(root, { inherit: false }),
			longhands: PROPERTY_NAMES.filter((name) => name !== 'all' && isLonghand(name)).toSorted(
				(a, b) => {
					const [ap, an] = canonical(a);
					const [bp, bn] = canonical(b);
					return ap - bp || (an < bn ? -1 : an > bn ? 1 : 0);
				},
			),
		};
	}
	return scratchStyle;
}

/** Every longhand css knows, in canonical order: by name, with vendor-prefixed ones last (CSSOM §6.6.1). */
function longhands(): readonly string[] {
	return scratch().longhands;
}

function isLonghand(name: string): boolean {
	const declarations = parseStyleAttribute(`${name}: initial`);
	return declarations.length === 1 && declarations[0]!.property === name;
}

const shorthandCache = new Map<string, readonly string[]>();

/** A shorthand's longhands, or none for a longhand or a name css doesn't know. */
function shorthandLonghands(name: string): readonly string[] {
	let parts = shorthandCache.get(name);
	if (parts === undefined) {
		const declarations = /^-?[a-z][a-z-]*$/.test(name)
			? parseStyleAttribute(`${name}: initial`)
			: [];
		parts =
			declarations.length > 1 || (declarations.length === 1 && declarations[0]!.property !== name)
				? declarations.map(({ property }) => property)
				: [];
		shorthandCache.set(name, parts);
	}
	return parts;
}

/** An element, or one of its pseudo-elements, and its computed style. */
interface Subject {
	readonly element: Element;
	readonly style: ComputedStyle;
}

/**
 * A longhand's resolved value (CSSOM §9): its computed value, except that a color is the absolute color it is used
 * as. Lengths stay computed, since layout's sizes aren't exposed yet, so a percentage width reads as a percentage.
 */
function resolvedValue(subject: Subject, property: string): CssValue | undefined {
	const value = subject.style.get(property);
	if (value === undefined || !COLOR_VALUED.test(property)) {
		return value;
	}
	// `auto` is used as `currentcolor` for the caret and, in a terminal, for an outline.
	if ((property === 'caret-color' || property === 'outline-color') && isKeyword(value, 'auto')) {
		return currentColorOf(subject);
	}
	return resolveColors(subject, value);
}

/** The properties whose values hold colors, which resolve to absolute colors. */
const COLOR_VALUED =
	/^(?:color|.*-color|fill|stroke|box-shadow|text-shadow|background-image|border-image-source|mask-image|list-style-image)$/;

/**
 * `value` with each color in it absolute: a named color as the sRGB color it names, `currentcolor` as the element's
 * color, and a system color css left as a keyword, because the terminal hasn't reported it, as a stand-in (see
 * `systemColor`). A mix or relative color css couldn't compute stays as css serializes it.
 */
function resolveColors(subject: Subject, value: CssValue): CssValue {
	switch (value.type) {
		case 'color': {
			if (value.name === undefined) {
				return value;
			}
			const { name: _, ...absolute } = value;
			return absolute;
		}
		case 'keyword': {
			if (value.value === 'currentcolor') {
				return currentColorOf(subject);
			}
			return isSystemColor(value.value) ? systemColor(subject, value.value) : value;
		}
		case 'list':
			return { ...value, items: value.items.map((item) => resolveColors(subject, item)) };
		case 'function':
			return { ...value, args: value.args.map((arg) => resolveColors(subject, arg)) };
		case 'color-mix':
			return {
				...value,
				items: value.items.map((item) => ({
					...item,
					color: resolveColors(subject, item.color),
				})),
			};
		default:
			return value;
	}
}

/** The color `currentcolor` is used as: the element's own `color`, resolved. */
function currentColorOf(subject: Subject): CssValue {
	const color = subject.style.get('color');
	if (color === undefined || isKeyword(color, 'currentcolor')) {
		return systemColor(subject, 'canvastext');
	}
	return resolveColors(subject, color);
}

function isKeyword(value: CssValue, keyword: string): boolean {
	return value.type === 'keyword' && value.value === keyword;
}

const SYSTEM_COLOR_NAMES = new Set<string>([
	'canvas',
	'canvastext',
	'linktext',
	'visitedtext',
	'activetext',
	'buttonface',
	'buttontext',
	'buttonborder',
	'field',
	'fieldtext',
	'highlight',
	'highlighttext',
	'selecteditem',
	'selecteditemtext',
	'mark',
	'marktext',
	'graytext',
	'accentcolor',
	'accentcolortext',
]);

function isSystemColor(name: string): name is SystemColor {
	return SYSTEM_COLOR_NAMES.has(name) || name in XTERM_PALETTE || name in DEPRECATED_COLORS;
}

/** The deprecated system colors and the ones they alias (CSS Color 4 Appendix A). */
const DEPRECATED_COLORS: Record<string, SystemColor> = {
	activeborder: 'buttonborder',
	activecaption: 'canvas',
	appworkspace: 'canvas',
	background: 'canvas',
	buttonhighlight: 'buttonface',
	buttonshadow: 'buttonface',
	captiontext: 'canvastext',
	inactiveborder: 'buttonborder',
	inactivecaption: 'canvas',
	inactivecaptiontext: 'graytext',
	infobackground: 'canvas',
	infotext: 'canvastext',
	menu: 'canvas',
	menutext: 'canvastext',
	scrollbar: 'canvas',
	threeddarkshadow: 'buttonborder',
	threedface: 'buttonface',
	threedhighlight: 'buttonborder',
	threedlightshadow: 'buttonborder',
	threedshadow: 'buttonborder',
	window: 'canvas',
	windowframe: 'buttonborder',
	windowtext: 'canvastext',
};

/**
 * The color a system color css left as a keyword stands for. css computes every system color the terminal
 * reported; one it hasn't is drawn by the terminal in its own default, which a script can't know. So it reads as:
 * - a palette color as xterm's default, the same stand-in css mixes and animates it with;
 * - the accent colors as the UA accent's palette colors;
 * - the other standard system colors as the canvas, its text, or a palette color, as ui's UA sheet draws them;
 * - `canvas` and `canvastext` as white and black in a light color scheme, black and white in a dark one.
 * Where the one it aliases was reported, it takes that color.
 */
function systemColor(subject: Subject, name: SystemColor): CssValue {
	const reported = styleDocumentOf(subject.element.ownerDocument).environment.systemColors;
	let current: string = DEPRECATED_COLORS[name] ?? name;
	for (let hops = 0; hops < 4; hops++) {
		const set = reported[current as SystemColor];
		if (typeof set === 'number') {
			return rgb(set);
		}
		if (typeof set === 'string') {
			current = set;
			continue;
		}
		const palette = XTERM_PALETTE[current];
		if (palette !== undefined) {
			return rgb(palette);
		}
		const alias =
			current === 'accentcolor'
				? UA_ACCENT
				: current === 'accentcolortext'
					? UA_ACCENT_TEXT
					: SYSTEM_COLOR_ALIASES[current];
		if (alias === undefined) {
			break;
		}
		current = alias;
	}
	const dark = colorSchemeOf(subject) === 'dark';
	const text = current === 'canvastext';
	return rgb(text === dark ? 0xffffff : 0x000000);
}

/** The system color each unreported standard one reads as; the accent colors read as the UA accent's. */
const SYSTEM_COLOR_ALIASES: Record<string, string> = {
	linktext: 'canvastext',
	visitedtext: 'canvastext',
	activetext: 'canvastext',
	buttonface: '-ansi-bright-black',
	buttontext: 'canvastext',
	buttonborder: 'canvastext',
	field: '-ansi-bright-black',
	fieldtext: 'canvastext',
	highlight: '-ansi-blue',
	highlighttext: '-ansi-bright-white',
	selecteditem: '-ansi-blue',
	selecteditemtext: '-ansi-bright-white',
	mark: '-ansi-yellow',
	marktext: '-ansi-black',
	graytext: '-ansi-bright-black',
};

/** xterm's default palette, which css uses for an unreported palette color in mixes and transitions. */
const XTERM_PALETTE: Record<string, number> = {
	'-ansi-black': 0x000000,
	'-ansi-red': 0xcd0000,
	'-ansi-green': 0x00cd00,
	'-ansi-yellow': 0xcdcd00,
	'-ansi-blue': 0x0000ee,
	'-ansi-magenta': 0xcd00cd,
	'-ansi-cyan': 0x00cdcd,
	'-ansi-white': 0xe5e5e5,
	'-ansi-bright-black': 0x7f7f7f,
	'-ansi-bright-red': 0xff0000,
	'-ansi-bright-green': 0x00ff00,
	'-ansi-bright-yellow': 0xffff00,
	'-ansi-bright-blue': 0x5c5cff,
	'-ansi-bright-magenta': 0xff00ff,
	'-ansi-bright-cyan': 0x00ffff,
	'-ansi-bright-white': 0xffffff,
};

/**
 * The element's used color scheme: one its `color-scheme` allows, preferring the environment's, which follows the
 * terminal's background. `normal` follows the environment, as the terminal is the page's only canvas.
 */
function colorSchemeOf({ element, style }: Subject): 'light' | 'dark' {
	const preferred = styleDocumentOf(element.ownerDocument).environment.colorScheme;
	const value = style.get('color-scheme');
	const keywords =
		value?.type === 'list'
			? value.items.flatMap((item) => (item.type === 'keyword' ? [item.value] : []))
			: value?.type === 'keyword'
				? [value.value]
				: [];
	if (keywords.includes(preferred) || !keywords.some((k) => k === 'light' || k === 'dark')) {
		return preferred;
	}
	return keywords.includes('dark') ? 'dark' : 'light';
}

function rgb(color: number): CssValue {
	return {
		type: 'color',
		space: 'srgb',
		channels: [((color >> 16) & 0xff) / 255, ((color >> 8) & 0xff) / 255, (color & 0xff) / 255],
		alpha: 1,
		legacy: true,
	};
}
