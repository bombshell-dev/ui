/* oxlint-disable bombshell-dev/max-params -- Style setters take a property, value, and priority. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
import { parse, type names, type ParseResult } from 'hueful';
import { asciiLowercase } from '../dom/ascii.ts';
import { InlineStyle } from './inline-style.ts';

/**
 * The terminal's own colors, which follow its theme: `canvas` and `canvastext` name its
 * default background and foreground, and `-ansi-*` its 16-color palette. They pass
 * through to `@bomb.sh/tty` as keywords, so the terminal resolves them, not Hueful.
 */
const SYSTEM_COLOR_KEYWORDS = [
	'canvas',
	'canvastext',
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
] as const;

export type SystemColorValue = (typeof SYSTEM_COLOR_KEYWORDS)[number];

const systemColors: ReadonlySet<string> = new Set(SYSTEM_COLOR_KEYWORDS);

/** A parsed color, a system color keyword, or `currentColor`. */
export type ColorComputedValue = ParseResult | SystemColorValue | 'currentColor';

/** Approximate CSS color syntax; Hueful validates the contents at runtime. */
export type ColorValue =
	| keyof typeof names
	| SystemColorValue
	| 'transparent'
	| 'currentColor'
	| `#${string}`
	| `${'rgb' | 'rgba' | 'hsl' | 'hsla' | 'hwb' | 'lab' | 'lch' | 'oklab' | 'oklch' | 'device-cmyk'}(${string})`;

export type DisplayValue = 'inline' | 'flex';

export type FlexDirectionValue = 'row' | 'column';

export type LengthValue = `${number}px`;
export type BorderWidthValue = '0px' | '1px' | 'thin';
export type BorderStyleValue = 'solid' | 'double' | 'dotted' | 'dashed' | 'none';
/** The `text-decoration-line` keywords, in the order their values serialize. */
const TEXT_DECORATION_LINES = ['underline', 'overline', 'line-through', 'blink'] as const;
export type TextDecorationLineKeyword = (typeof TEXT_DECORATION_LINES)[number];
/** `none`, or each line keyword at most once, in any order. */
export type TextDecorationLineValue =
	| 'none'
	| TextDecorationLineKeyword
	| `${TextDecorationLineKeyword} ${string}`;

/** The lines a `text-decoration-line` value draws. */
export interface TextDecorationLines {
	readonly underline: boolean;
	readonly overline: boolean;
	readonly lineThrough: boolean;
	readonly blink: boolean;
}

export type TextDecorationStyleValue = 'solid' | 'double' | 'dotted' | 'dashed' | 'wavy';

/** The CSS `cursor` keywords. */
const CURSOR_KEYWORDS = [
	'auto',
	'default',
	'none',
	'context-menu',
	'help',
	'pointer',
	'progress',
	'wait',
	'cell',
	'crosshair',
	'text',
	'vertical-text',
	'alias',
	'copy',
	'move',
	'no-drop',
	'not-allowed',
	'grab',
	'grabbing',
	'e-resize',
	'n-resize',
	'ne-resize',
	'nw-resize',
	's-resize',
	'se-resize',
	'sw-resize',
	'w-resize',
	'ew-resize',
	'ns-resize',
	'nesw-resize',
	'nwse-resize',
	'col-resize',
	'row-resize',
	'all-scroll',
	'zoom-in',
	'zoom-out',
] as const;

export type CursorValue = (typeof CURSOR_KEYWORDS)[number];

export interface StyleValues {
	color: StyleValue<ColorComputedValue, ColorValue>;
	display: StyleValue<DisplayValue>;
	flexDirection: StyleValue<FlexDirectionValue>;
	gap: StyleValue<number, LengthValue>;
	paddingTop: StyleValue<number, LengthValue>;
	paddingRight: StyleValue<number, LengthValue>;
	paddingBottom: StyleValue<number, LengthValue>;
	paddingLeft: StyleValue<number, LengthValue>;
	borderStyle: StyleValue<BorderStyleValue>;
	borderTopWidth: StyleValue<number | 'thin', BorderWidthValue>;
	borderRightWidth: StyleValue<number | 'thin', BorderWidthValue>;
	borderBottomWidth: StyleValue<number | 'thin', BorderWidthValue>;
	borderLeftWidth: StyleValue<number | 'thin', BorderWidthValue>;
	borderColor: StyleValue<ColorComputedValue, ColorValue>;
	cursor: StyleValue<CursorValue>;
	textDecorationLine: StyleValue<TextDecorationLines, TextDecorationLineValue>;
	textDecorationStyle: StyleValue<TextDecorationStyleValue>;
	textDecorationColor: StyleValue<ColorComputedValue, ColorValue>;
}

export interface StyleValue<T, R extends string = T extends string ? T : never> {
	value: T;
	representation: R;
}

/** Each supported property's CSS name, and the camel-cased name of its accessor. */
const propertyNames = {
	color: 'color',
	display: 'display',
	'flex-direction': 'flexDirection',
	gap: 'gap',
	'padding-top': 'paddingTop',
	'padding-right': 'paddingRight',
	'padding-bottom': 'paddingBottom',
	'padding-left': 'paddingLeft',
	'border-style': 'borderStyle',
	'border-top-width': 'borderTopWidth',
	'border-right-width': 'borderRightWidth',
	'border-bottom-width': 'borderBottomWidth',
	'border-left-width': 'borderLeftWidth',
	'border-color': 'borderColor',
	cursor: 'cursor',
	'text-decoration-line': 'textDecorationLine',
	'text-decoration-style': 'textDecorationStyle',
	'text-decoration-color': 'textDecorationColor',
} as const satisfies Record<string, keyof StyleValues>;

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its accessors.
export class StyleDeclaration {
	#values: Partial<StyleValues> = {};
	#important = new Set<keyof StyleValues>();
	#changed: () => void;
	#browserStyle: () => string | null;
	#inline: InlineStyle | undefined;

	/** `browserStyle` gives the `style` attribute of an element that takes any CSS, and null for one that takes ui's subset. */
	constructor(changed: () => void = () => {}, browserStyle: () => string | null = () => null) {
		this.#changed = changed;
		this.#browserStyle = browserStyle;
	}

	/** The declarations of an element that takes any CSS. */
	#any(): InlineStyle | undefined {
		if (this.#inline === undefined) {
			const attribute = this.#browserStyle();
			if (attribute === null) {
				return undefined;
			}
			// What an element declared before it took any CSS is kept: its attribute, unless they disagree by now.
			const subset = new StyleDeclaration();
			subset.cssText = attribute;
			const { cssText } = this;
			this.#inline = new InlineStyle(subset.cssText === cssText ? attribute : cssText);
		}
		return this.#inline;
	}

	/** The text to draw an element with that takes any CSS. */
	get source(): string | undefined {
		if (this.#inline === undefined && this.#browserStyle() === '' && this.cssText === '') {
			return '';
		}
		return this.#any()?.source;
	}

	/** Gives every property in `names` that has no accessor one under both of its names. */
	static defineProperties(names: readonly string[]): void {
		for (const name of names) {
			const camel = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
			for (const key of new Set([camel, name])) {
				if (key !== '' && !(key in StyleDeclaration.prototype)) {
					Object.defineProperty(StyleDeclaration.prototype, key, {
						get(this: StyleDeclaration) {
							return this.getPropertyValue(name);
						},
						set(this: StyleDeclaration, value: string | null) {
							this.setProperty(name, value);
						},
						configurable: true,
					});
				}
			}
		}
	}

	get values(): Readonly<Partial<StyleValues>> {
		return { ...this.#values };
	}

	getPropertyValue(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyValue requires a property name');
		}
		const name = asciiLowercase(`${property}`);
		const any = this.#any();
		if (any) {
			return any.get(propertyName(`${property}`));
		}
		if (name === 'text-decoration') {
			return this.textDecoration;
		}
		const key = styleProperty(name);
		return key === undefined ? '' : this.#getProperty(key);
	}

	getPropertyPriority(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyPriority requires a property name');
		}
		const name = asciiLowercase(`${property}`);
		const any = this.#any();
		if (any) {
			return any.isImportant(propertyName(`${property}`)) ? 'important' : '';
		}
		if (name === 'text-decoration') {
			return TEXT_DECORATION.every((key) => this.#important.has(key)) ? 'important' : '';
		}
		const key = styleProperty(name);
		return key !== undefined && this.#important.has(key) ? 'important' : '';
	}

	get cssText(): string {
		if (this.#inline) {
			return this.#inline.cssText;
		}
		return Object.entries(this.#values)
			.map(([key, { representation }]) => {
				const important = this.#important.has(key as keyof StyleValues) ? ' !important' : '';
				return `${dashedNames[key as keyof StyleValues]}: ${representation}${important};`;
			})
			.join(' ');
	}

	set cssText(text: string) {
		const any = this.#any();
		if (any) {
			any.replace(`${text}`);
			this.#changed();
			return;
		}
		const declarations = `${text}`.split(';');
		this.#values = {};
		this.#important.clear();
		for (const declaration of declarations) {
			this.#declare(declaration);
		}
		this.#changed();
	}

	setProperty(property: string, value: string | null, priority: string | null = ''): void {
		if (arguments.length < 2) {
			throw new TypeError('setProperty requires a property name and value');
		}
		const name = `${property}`;
		const normalValue = value === null ? '' : `${value}`;
		const normalPriority = priority === null ? '' : asciiLowercase(`${priority}`);
		if (normalValue !== '' && normalPriority !== '' && normalPriority !== 'important') {
			return;
		}
		const any = this.#any();
		if (any) {
			if (
				any.set(propertyName(name), {
					value: normalValue,
					important: normalPriority === 'important',
				})
			) {
				this.#changed();
			}
			return;
		}
		if (asciiLowercase(name) === 'text-decoration') {
			if (this.#storeTextDecoration(normalValue, normalPriority === 'important')) {
				this.#changed();
			}
			return;
		}
		const key = styleProperty(name);
		if (key === undefined) {
			return;
		}
		this.#setProperty(key, normalValue, normalPriority === 'important');
	}

	/**
	 * Removes a declaration and returns its old value.
	 * https://drafts.csswg.org/cssom/#dom-cssstyledeclaration-removeproperty
	 */
	removeProperty(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('removeProperty requires a property name');
		}
		const previous = this.getPropertyValue(property);
		this.setProperty(property, '');
		return previous;
	}

	static {
		for (const [dashed, key] of Object.entries(propertyNames)) {
			// Web IDL gives each name its own getter and setter functions.
			for (const name of [key, dashed]) {
				Object.defineProperty(StyleDeclaration.prototype, name, {
					get(this: StyleDeclaration) {
						return this.#getProperty(key);
					},
					set(this: StyleDeclaration, value: unknown) {
						this.#setProperty(key, value);
					},
					configurable: true,
				});
			}
		}
	}

	/** The `text-decoration` shorthand: a line, style, and color in any order, each optional. */
	set textDecoration(value: string) {
		if (this.#any()) {
			this.setProperty('text-decoration', value);
			return;
		}
		if (this.#storeTextDecoration(`${value}`, false)) {
			this.#changed();
		}
	}

	/** Serializes the shorthand only when every longhand is set, leaving out initial values. */
	get textDecoration(): string {
		const any = this.#any();
		if (any) {
			return any.get('text-decoration');
		}
		const line = this.#values.textDecorationLine;
		const style = this.#values.textDecorationStyle;
		const color = this.#values.textDecorationColor;
		if (line === undefined || style === undefined || color === undefined) {
			return '';
		}
		const parts: string[] = [];
		if (style.value !== 'solid') parts.push(style.representation);
		if (color.value !== 'currentColor') parts.push(color.representation);
		if (line.representation !== 'none' || parts.length === 0) parts.unshift(line.representation);
		return parts.join(' ');
	}

	set 'text-decoration'(value: string) {
		this.textDecoration = value;
	}

	get 'text-decoration'(): string {
		return this.textDecoration;
	}

	/**
	 * Applies the `text-decoration` shorthand to its three longhands, resetting the ones it omits,
	 * and reports whether it changed anything. An empty value clears them; an invalid one changes nothing.
	 */
	#storeTextDecoration(value: string, important: boolean): boolean {
		const longhands = value.trim() === '' ? NO_TEXT_DECORATION : parseTextDecoration(value);
		if (longhands === undefined) {
			return false;
		}
		let changed = false;
		for (const key of TEXT_DECORATION) {
			changed = this.#store(key, longhands[key], important) || changed;
		}
		return changed;
	}

	#declare(declaration: string): void {
		const colon = declaration.indexOf(':');
		const name = colon === -1 ? '' : asciiLowercase(declaration.slice(0, colon).trim());
		const key = styleProperty(name);
		if (key === undefined && name !== 'text-decoration') {
			return;
		}
		let value = declaration.slice(colon + 1).trim();
		const bang = value.lastIndexOf('!');
		const important = bang !== -1 && asciiLowercase(value.slice(bang + 1).trim()) === 'important';
		if (important) {
			value = value.slice(0, bang);
		}
		if (key === undefined) {
			if (value.trim() !== '') this.#storeTextDecoration(value, important);
			return;
		}
		this.#store(key, value, important);
	}

	#setProperty<K extends keyof StyleValues>(key: K, input: unknown, important = false): void {
		if (this.#any()) {
			this.setProperty(dashedNames[key], input as string | null);
			return;
		}
		if (this.#store(key, input, important)) {
			this.#changed();
		}
	}

	/** Applies one declaration and reports whether it changed anything, leaving notification to the caller. */
	#store<K extends keyof StyleValues>(key: K, input: unknown, important: boolean): boolean {
		const value = input === null ? '' : `${input}`;
		if (value === '') {
			if (this.#values[key] === undefined) {
				return false;
			}
			delete this.#values[key];
			this.#important.delete(key);
			return true;
		}
		let representation = value.trim() as StyleValues[K]['representation'];
		const parsed = propertyParsers[key](representation);

		// ignore styles that can't be validated and converted;
		if (parsed === null) {
			return false; //todo: issue warning.
		}
		if (key === 'textDecorationLine') {
			// Line keywords serialize in a fixed order, whatever order they were written in.
			representation = serializeTextDecorationLines(
				parsed as TextDecorationLines,
			) as StyleValues[K]['representation'];
		}

		this.#values[key] = { value: parsed, representation } as StyleValues[K];
		if (important) {
			this.#important.add(key);
		} else {
			this.#important.delete(key);
		}
		return true;
	}

	#getProperty<K extends keyof StyleValues>(property: K): StyleValues[K]['representation'] | '' {
		const any = this.#any();
		if (any) {
			return any.get(dashedNames[property]) as StyleValues[K]['representation'];
		}
		return this.#values[property]?.representation ?? '';
	}
}

type StyleProperties = {
	-readonly [Key in keyof StyleValues]: StyleValues[Key]['representation'] | '';
} & {
	-readonly [Name in keyof typeof propertyNames]:
		| StyleValues[(typeof propertyNames)[Name]]['representation']
		| '';
};

// Every property is an accessor under both of its names; this interface types them.
export interface StyleDeclaration extends StyleProperties {}

const dashedNames = Object.fromEntries(
	Object.entries(propertyNames).map(([dashed, key]) => [key, dashed]),
) as Record<keyof StyleValues, keyof typeof propertyNames>;

/** A property's name as css spells it: a custom property's is kept as written. */
function propertyName(property: string): string {
	return property.startsWith('--') ? property : asciiLowercase(property);
}

function styleProperty(property: string): keyof StyleValues | undefined {
	const name = asciiLowercase(property);
	return Object.hasOwn(propertyNames, name)
		? propertyNames[name as keyof typeof propertyNames]
		: undefined;
}

/** The longhands of the `text-decoration` shorthand. */
const TEXT_DECORATION = [
	'textDecorationLine',
	'textDecorationStyle',
	'textDecorationColor',
] as const;

type TextDecorationLonghands = Record<(typeof TEXT_DECORATION)[number], string>;

/** Empty values, which clear the longhands. */
const NO_TEXT_DECORATION: TextDecorationLonghands = {
	textDecorationLine: '',
	textDecorationStyle: '',
	textDecorationColor: '',
};

const TEXT_DECORATION_STYLES = ['solid', 'double', 'dotted', 'dashed', 'wavy'] as const;

/** The field of {@link TextDecorationLines} each line keyword sets. */
const TEXT_DECORATION_LINE_FIELDS = {
	underline: 'underline',
	overline: 'overline',
	'line-through': 'lineThrough',
	blink: 'blink',
} as const satisfies Record<TextDecorationLineKeyword, keyof TextDecorationLines>;

/** The lines of a `text-decoration-line` value: `none`, or each line keyword at most once. */
function parseTextDecorationLines(lines: readonly string[]): TextDecorationLines | null {
	if (lines.length === 1 && lines[0] === 'none') {
		return { underline: false, overline: false, lineThrough: false, blink: false };
	}
	if (lines.length === 0 || new Set(lines).size !== lines.length) {
		return null;
	}
	if (!lines.every((line) => (TEXT_DECORATION_LINES as readonly string[]).includes(line))) {
		return null;
	}
	return {
		underline: lines.includes('underline'),
		overline: lines.includes('overline'),
		lineThrough: lines.includes('line-through'),
		blink: lines.includes('blink'),
	};
}

function serializeTextDecorationLines(lines: TextDecorationLines): TextDecorationLineValue {
	const keywords = TEXT_DECORATION_LINES.filter(
		(keyword) => lines[TEXT_DECORATION_LINE_FIELDS[keyword]],
	);
	return keywords.length === 0 ? 'none' : (keywords.join(' ') as TextDecorationLineValue);
}

/**
 * Whether a token is a `text-decoration-thickness`: `auto`, `from-font`, or a length or
 * percentage. The shorthand accepts one, but a terminal cell draws one weight of underline.
 */
function isTextDecorationThickness(token: string): boolean {
	const value = asciiLowercase(token);
	return (
		value === 'auto' ||
		value === 'from-font' ||
		value === '0' ||
		/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|[a-z]+)$/.test(value) ||
		/^calc\(.*\)$/.test(value)
	);
}

/** Splits a value on whitespace outside parentheses, so `rgb(0 0 0)` stays one token. */
function tokens(value: string): string[] {
	const result: string[] = [];
	let depth = 0;
	let token = '';
	for (const char of value.trim()) {
		if (char === '(') depth++;
		if (char === ')') depth--;
		if (depth === 0 && /\s/.test(char)) {
			if (token !== '') result.push(token);
			token = '';
		} else {
			token += char;
		}
	}
	if (token !== '') result.push(token);
	return result;
}

/** The longhand values a `text-decoration` value sets, with initial values for the parts it omits. */
function parseTextDecoration(value: string): TextDecorationLonghands | undefined {
	let line: string[] | undefined;
	let lineEnded = false;
	let style: string | undefined;
	let color: string | undefined;
	let thickness: string | undefined;
	for (const token of tokens(value)) {
		const isLine = token === 'none' || (TEXT_DECORATION_LINES as readonly string[]).includes(token);
		if (line !== undefined && !isLine) {
			lineEnded = true;
		}
		if (isLine && !lineEnded) {
			// The line's keywords form one component, so they sit together.
			line ??= [];
			line.push(token);
		} else if (
			style === undefined &&
			(TEXT_DECORATION_STYLES as readonly string[]).includes(token)
		) {
			style = token;
		} else if (color === undefined && parseTextDecorationColor(token) !== null) {
			color = token;
		} else if (thickness === undefined && isTextDecorationThickness(token)) {
			// Accepted for compatibility and ignored.
			thickness = token;
		} else {
			return undefined;
		}
	}
	const lines = line === undefined ? undefined : parseTextDecorationLines(line);
	if (lines === null) {
		return undefined;
	}
	return {
		textDecorationLine: lines === undefined ? 'none' : serializeTextDecorationLines(lines),
		textDecorationStyle: style ?? 'solid',
		textDecorationColor: color ?? 'currentColor',
	};
}

function parseLength(representation: string): number | null {
	const value = Number(representation.slice(0, -2));
	return /^\d+px$/.test(representation) && Number.isSafeInteger(value) ? value : null;
}

/** A border width in cells, or `thin`: a line under a cell wide, which tty draws itself. */
function parseBorderWidth(representation: string): number | 'thin' | null {
	if (representation === 'thin') {
		return 'thin';
	}
	const value = parseLength(representation);
	return value !== null && value <= 1 ? value : null;
}

function parseColor(representation: string): ColorComputedValue | null {
	if (representation === 'currentColor') {
		return representation;
	}
	const keyword = asciiLowercase(representation);
	return systemColors.has(keyword) ? (keyword as SystemColorValue) : parse(representation);
}

/** A color, where `currentcolor` matches in any case, as color keywords do. */
function parseTextDecorationColor(representation: string): ColorComputedValue | null {
	return asciiLowercase(representation) === 'currentcolor'
		? 'currentColor'
		: parseColor(representation);
}

function oneOf<const T extends string>(...values: T[]): (representation: string) => T | null {
	return (representation) => values.find((value) => value === representation) ?? null;
}

/** Each property's parser, which returns `null` for a value the property doesn't accept. */
const propertyParsers = {
	color: parseColor,
	display: oneOf('inline', 'flex'),
	flexDirection: oneOf('row', 'column'),
	gap: parseLength,
	paddingTop: parseLength,
	paddingRight: parseLength,
	paddingBottom: parseLength,
	paddingLeft: parseLength,
	borderStyle: oneOf('solid', 'double', 'dotted', 'dashed', 'none'),
	borderTopWidth: parseBorderWidth,
	borderRightWidth: parseBorderWidth,
	borderBottomWidth: parseBorderWidth,
	borderLeftWidth: parseBorderWidth,
	borderColor: parseColor,
	cursor: oneOf(...CURSOR_KEYWORDS),
	textDecorationLine: (representation) => parseTextDecorationLines(tokens(representation)),
	textDecorationStyle: oneOf(...TEXT_DECORATION_STYLES),
	textDecorationColor: parseTextDecorationColor,
} satisfies {
	[K in keyof StyleValues]: (representation: string) => StyleValues[K]['value'] | null;
};
