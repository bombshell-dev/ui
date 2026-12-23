/* oxlint-disable bombshell-dev/max-params -- Style setters take a property, value, and priority. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
import { parse, type names, type ParseResult } from 'hueful';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { asciiLowercase } from './ascii.ts';

/**
 * The terminal's own colors, which follow its theme: `canvas` and `canvastext` name its
 * default background and foreground, and `-ansi-*` its 16-color palette. They pass
 * through to `@bomb.sh/tty` as keywords, so the terminal resolves them, not Hueful.
 * `accentcolor` and `accentcolortext` name the user agent's accent and the text drawn on
 * it, which layout maps to palette colors.
 */
const SYSTEM_COLOR_KEYWORDS = [
	'canvas',
	'canvastext',
	'accentcolor',
	'accentcolortext',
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

export type DisplayValue = 'inline' | 'block' | 'flex';

export type FlexDirectionValue = 'row' | 'column';

/** A terminal cell in CSS px: https://github.com/bombshell-dev/tty/issues/201 */
export const CELL_WIDTH = 8;
export const CELL_HEIGHT = 16;

const FONT_SIZE = 16;
const INCH = 96;

/** CSS px in one of each supported length unit. */
const LENGTH_UNITS = {
	px: 1,
	ch: CELL_WIDTH,
	ex: CELL_WIDTH,
	lh: CELL_HEIGHT,
	cap: CELL_HEIGHT,
	em: FONT_SIZE,
	ic: FONT_SIZE,
	rch: CELL_WIDTH,
	rex: CELL_WIDTH,
	rlh: CELL_HEIGHT,
	rcap: CELL_HEIGHT,
	rem: FONT_SIZE,
	ric: FONT_SIZE,
	in: INCH,
	cm: INCH / 2.54,
	mm: INCH / 25.4,
	Q: INCH / 101.6,
	pt: INCH / 72,
	pc: INCH / 6,
} as const;

export type LengthValue = `${number}${keyof typeof LENGTH_UNITS}`;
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

/** `normal`, `bold`, or a number from 1 to 1000. Relative weights are not supported. */
export type FontWeightValue = 'normal' | 'bold' | `${number}`;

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
	backgroundColor: StyleValue<ColorComputedValue, ColorValue>;
	accentColor: StyleValue<ColorComputedValue | 'auto', ColorValue | 'auto'>;
	cursor: StyleValue<CursorValue>;
	fontWeight: StyleValue<number, FontWeightValue>;
	textDecorationLine: StyleValue<TextDecorationLines, TextDecorationLineValue>;
	textDecorationStyle: StyleValue<TextDecorationStyleValue>;
	textDecorationColor: StyleValue<ColorComputedValue, ColorValue>;
}

export interface StyleValue<T, R extends string = T extends string ? T : never> {
	value: T;
	representation: R;
}

export class StyleDeclaration {
	#values: Partial<StyleValues>;
	#important = new Set<keyof StyleValues>();
	#changed: () => void;
	constructor(changed: () => void = () => {}) {
		this.#values = {};
		this.#changed = changed;
	}

	get values(): Readonly<Partial<StyleValues>> {
		return { ...this.#values };
	}

	getPropertyValue(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyValue requires a property name');
		}
		const name = asciiLowercase(`${property}`);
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
		if (name === 'text-decoration') {
			return TEXT_DECORATION.every((key) => this.#important.has(key)) ? 'important' : '';
		}
		const key = styleProperty(name);
		return key !== undefined && this.#important.has(key) ? 'important' : '';
	}

	get cssText(): string {
		return Object.entries(this.#values)
			.map(([key, { representation }]) => {
				const important = this.#important.has(key as keyof StyleValues) ? ' !important' : '';
				return `${dashedNames[key as keyof StyleValues]}: ${representation}${important};`;
			})
			.join(' ');
	}

	set cssText(text: string) {
		const source = `${text}`;
		this.#values = {};
		this.#important.clear();
		for (let start = 0; start < source.length;) {
			const semicolon = source.indexOf(';', start);
			const end = semicolon === -1 ? source.length : semicolon;
			this.#declare(source.slice(start, end));
			start = end + 1;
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

	set color(value: ColorValue | '') {
		this.#setProperty('color', value);
	}

	get color(): ColorValue | '' {
		return this.#getProperty('color');
	}

	set display(value: DisplayValue | '') {
		this.#setProperty('display', value);
	}

	get display(): DisplayValue | '' {
		return this.#getProperty('display');
	}

	set flexDirection(value: FlexDirectionValue | '') {
		this.#setProperty('flexDirection', value);
	}

	get flexDirection(): FlexDirectionValue | '' {
		return this.#getProperty('flexDirection');
	}

	set 'flex-direction'(value: FlexDirectionValue | '') {
		this.flexDirection = value;
	}

	get 'flex-direction'(): FlexDirectionValue | '' {
		return this.flexDirection;
	}

	set gap(value: LengthValue | '') {
		this.#setProperty('gap', value);
	}

	get gap(): LengthValue | '' {
		return this.#getProperty('gap');
	}

	set paddingTop(value: LengthValue | '') {
		this.#setProperty('paddingTop', value);
	}

	get paddingTop(): LengthValue | '' {
		return this.#getProperty('paddingTop');
	}

	set 'padding-top'(value: LengthValue | '') {
		this.paddingTop = value;
	}

	get 'padding-top'(): LengthValue | '' {
		return this.paddingTop;
	}

	set paddingRight(value: LengthValue | '') {
		this.#setProperty('paddingRight', value);
	}

	get paddingRight(): LengthValue | '' {
		return this.#getProperty('paddingRight');
	}

	set 'padding-right'(value: LengthValue | '') {
		this.paddingRight = value;
	}

	get 'padding-right'(): LengthValue | '' {
		return this.paddingRight;
	}

	set paddingBottom(value: LengthValue | '') {
		this.#setProperty('paddingBottom', value);
	}

	get paddingBottom(): LengthValue | '' {
		return this.#getProperty('paddingBottom');
	}

	set 'padding-bottom'(value: LengthValue | '') {
		this.paddingBottom = value;
	}

	get 'padding-bottom'(): LengthValue | '' {
		return this.paddingBottom;
	}

	set paddingLeft(value: LengthValue | '') {
		this.#setProperty('paddingLeft', value);
	}

	get paddingLeft(): LengthValue | '' {
		return this.#getProperty('paddingLeft');
	}

	set 'padding-left'(value: LengthValue | '') {
		this.paddingLeft = value;
	}

	get 'padding-left'(): LengthValue | '' {
		return this.paddingLeft;
	}

	set borderTopWidth(value: BorderWidthValue | '') {
		this.#setProperty('borderTopWidth', value);
	}

	get borderTopWidth(): BorderWidthValue | '' {
		return this.#getProperty('borderTopWidth');
	}

	set 'border-top-width'(value: BorderWidthValue | '') {
		this.borderTopWidth = value;
	}

	get 'border-top-width'(): BorderWidthValue | '' {
		return this.borderTopWidth;
	}

	set borderRightWidth(value: BorderWidthValue | '') {
		this.#setProperty('borderRightWidth', value);
	}

	get borderRightWidth(): BorderWidthValue | '' {
		return this.#getProperty('borderRightWidth');
	}

	set 'border-right-width'(value: BorderWidthValue | '') {
		this.borderRightWidth = value;
	}

	get 'border-right-width'(): BorderWidthValue | '' {
		return this.borderRightWidth;
	}

	set borderBottomWidth(value: BorderWidthValue | '') {
		this.#setProperty('borderBottomWidth', value);
	}

	get borderBottomWidth(): BorderWidthValue | '' {
		return this.#getProperty('borderBottomWidth');
	}

	set 'border-bottom-width'(value: BorderWidthValue | '') {
		this.borderBottomWidth = value;
	}

	get 'border-bottom-width'(): BorderWidthValue | '' {
		return this.borderBottomWidth;
	}

	set borderLeftWidth(value: BorderWidthValue | '') {
		this.#setProperty('borderLeftWidth', value);
	}

	get borderLeftWidth(): BorderWidthValue | '' {
		return this.#getProperty('borderLeftWidth');
	}

	set 'border-left-width'(value: BorderWidthValue | '') {
		this.borderLeftWidth = value;
	}

	get 'border-left-width'(): BorderWidthValue | '' {
		return this.borderLeftWidth;
	}

	set borderStyle(value: BorderStyleValue | '') {
		this.#setProperty('borderStyle', value);
	}

	get borderStyle(): BorderStyleValue | '' {
		return this.#getProperty('borderStyle');
	}

	set 'border-style'(value: BorderStyleValue | '') {
		this.borderStyle = value;
	}

	get 'border-style'(): BorderStyleValue | '' {
		return this.borderStyle;
	}

	set borderColor(value: ColorValue | '') {
		this.#setProperty('borderColor', value);
	}

	get borderColor(): ColorValue | '' {
		return this.#getProperty('borderColor');
	}

	set 'border-color'(value: ColorValue | '') {
		this.borderColor = value;
	}

	get 'border-color'(): ColorValue | '' {
		return this.borderColor;
	}

	set backgroundColor(value: ColorValue | '') {
		this.#setProperty('backgroundColor', value);
	}

	get backgroundColor(): ColorValue | '' {
		return this.#getProperty('backgroundColor');
	}

	set 'background-color'(value: ColorValue | '') {
		this.backgroundColor = value;
	}

	get 'background-color'(): ColorValue | '' {
		return this.backgroundColor;
	}

	set accentColor(value: ColorValue | 'auto' | '') {
		this.#setProperty('accentColor', value);
	}

	get accentColor(): ColorValue | 'auto' | '' {
		return this.#getProperty('accentColor');
	}

	set 'accent-color'(value: ColorValue | 'auto' | '') {
		this.accentColor = value;
	}

	get 'accent-color'(): ColorValue | 'auto' | '' {
		return this.accentColor;
	}

	set fontWeight(value: FontWeightValue | '') {
		this.#setProperty('fontWeight', value);
	}

	get fontWeight(): FontWeightValue | '' {
		return this.#getProperty('fontWeight');
	}

	set 'font-weight'(value: FontWeightValue | '') {
		this.fontWeight = value;
	}

	get 'font-weight'(): FontWeightValue | '' {
		return this.fontWeight;
	}

	set cursor(value: CursorValue | '') {
		this.#setProperty('cursor', value);
	}

	get cursor(): CursorValue | '' {
		return this.#getProperty('cursor');
	}

	set textDecorationLine(value: TextDecorationLineValue | '') {
		this.#setProperty('textDecorationLine', value);
	}

	get textDecorationLine(): TextDecorationLineValue | '' {
		return this.#getProperty('textDecorationLine');
	}

	set 'text-decoration-line'(value: TextDecorationLineValue | '') {
		this.textDecorationLine = value;
	}

	get 'text-decoration-line'(): TextDecorationLineValue | '' {
		return this.textDecorationLine;
	}

	set textDecorationStyle(value: TextDecorationStyleValue | '') {
		this.#setProperty('textDecorationStyle', value);
	}

	get textDecorationStyle(): TextDecorationStyleValue | '' {
		return this.#getProperty('textDecorationStyle');
	}

	set 'text-decoration-style'(value: TextDecorationStyleValue | '') {
		this.textDecorationStyle = value;
	}

	get 'text-decoration-style'(): TextDecorationStyleValue | '' {
		return this.textDecorationStyle;
	}

	set textDecorationColor(value: ColorValue | '') {
		this.#setProperty('textDecorationColor', value);
	}

	get textDecorationColor(): ColorValue | '' {
		return this.#getProperty('textDecorationColor');
	}

	set 'text-decoration-color'(value: ColorValue | '') {
		this.textDecorationColor = value;
	}

	get 'text-decoration-color'(): ColorValue | '' {
		return this.textDecorationColor;
	}

	/** The `text-decoration` shorthand: a line, style, and color in any order, each optional. */
	set textDecoration(value: string) {
		if (this.#storeTextDecoration(`${value}`, false)) {
			this.#changed();
		}
	}

	/** Serializes the shorthand only when every longhand is set, leaving out initial values. */
	get textDecoration(): string {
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
		if (value.trim() === '') {
			let changed = false;
			for (const key of TEXT_DECORATION) {
				changed = this.#store(key, '', important) || changed;
			}
			return changed;
		}
		const parsed = parseTextDecoration(value);
		if (parsed === undefined) {
			return false;
		}
		let changed = false;
		for (const key of TEXT_DECORATION) {
			changed = this.#store(key, parsed[key], important) || changed;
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
		const result = propertySchemas[key]['~standard'].validate(
			representation,
		) as StandardSchemaV1.Result<StyleValues[K]['value']>;

		// ignore styles that can't be validated and converted;
		if (result.issues) {
			return false; //todo: issue warning.
		}
		if (key === 'textDecorationLine') {
			// Line keywords serialize in a fixed order, whatever order they were written in.
			representation = serializeTextDecorationLines(
				result.value as TextDecorationLines,
			) as StyleValues[K]['representation'];
		}

		this.#values[key] = { value: result.value, representation } as StyleValues[K];
		if (important) {
			this.#important.add(key);
		} else {
			this.#important.delete(key);
		}
		return true;
	}

	#getProperty<K extends keyof StyleValues>(property: K): StyleValues[K]['representation'] | '' {
		return this.#values[property]?.representation ?? '';
	}
}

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
	'background-color': 'backgroundColor',
	'accent-color': 'accentColor',
	cursor: 'cursor',
	'font-weight': 'fontWeight',
	'text-decoration-line': 'textDecorationLine',
	'text-decoration-style': 'textDecorationStyle',
	'text-decoration-color': 'textDecorationColor',
} as const satisfies Record<string, keyof StyleValues>;

const dashedNames = Object.fromEntries(
	Object.entries(propertyNames).map(([dashed, key]) => [key, dashed]),
) as Record<keyof StyleValues, keyof typeof propertyNames>;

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
function parseTextDecoration(
	value: string,
): Record<(typeof TEXT_DECORATION)[number], string> | undefined {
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
		} else if (
			color === undefined &&
			!(schema.textDecorationColor['~standard'].validate(token) as StandardSchemaV1.Result<unknown>)
				.issues
		) {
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

/** A nonnegative length in CSS px. */
function parseLength(representation: string): number | null {
	const match = /^(\d*\.?\d+)([a-zA-Z]+)$/.exec(representation);
	if (match === null || !Object.hasOwn(LENGTH_UNITS, match[2]!)) {
		return null;
	}
	const value = Number(match[1]) * LENGTH_UNITS[match[2] as keyof typeof LENGTH_UNITS];
	return Number.isFinite(value) ? value : null;
}

/** A border width in cells, or `thin`: a line under a cell wide, which tty draws itself. */
function parseBorderWidth(representation: string): number | 'thin' | null {
	if (representation === 'thin') {
		return 'thin';
	}
	if (representation === '0px') return 0;
	return representation === '1px' ? 1 : null;
}

const schema = {
	// https://drafts.csswg.org/css-fonts-4/#font-weight-prop
	fontWeight: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<number> {
				const keyword = typeof input === 'string' ? asciiLowercase(input.trim()) : '';
				const value =
					keyword === 'normal'
						? 400
						: keyword === 'bold'
							? 700
							: /^\d+(?:\.\d+)?$/.test(keyword)
								? Number(keyword)
								: Number.NaN;
				return value >= 1 && value <= 1000
					? { value }
					: { issues: [{ message: 'Expected normal, bold, or a number from 1 to 1000' }] };
			},
		},
	} satisfies StandardSchemaV1<FontWeightValue, number>,
	enum<const T extends string>(...values: T[]) {
		return {
			'~standard': {
				version: 1,
				vendor: '@clack/ui',
				validate(input: unknown): StandardSchemaV1.Result<T> {
					const value = values.find((candidate) => candidate === input);
					return value === undefined
						? { issues: [{ message: `Expected one of: ${values.join(', ')}` }] }
						: { value };
				},
			},
		} satisfies StandardSchemaV1<T>;
	},
	length: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<number> {
				const value = typeof input === 'string' ? parseLength(input) : null;
				return value === null
					? {
							issues: [
								{
									message: `Expected a nonnegative length in ${Object.keys(LENGTH_UNITS).join(', ')}`,
								},
							],
						}
					: { value };
			},
		},
	} satisfies StandardSchemaV1<LengthValue, number>,
	borderWidth: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<number | 'thin'> {
				const value =
					typeof input === 'string' ? parseBorderWidth(input) : null;
				return value === null
					? { issues: [{ message: 'Expected a border width of 0px, 1px, or thin' }] }
					: { value };
			},
		},
	} satisfies StandardSchemaV1<BorderWidthValue, number | 'thin'>,
	borderColor: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<ColorComputedValue> {
				if (input === 'currentColor') {
					return { value: input };
				}
				return schema.color['~standard'].validate(input);
			},
		},
	} satisfies StandardSchemaV1<ColorValue, ColorComputedValue>,

	accentColor: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<ColorComputedValue | 'auto'> {
				if (typeof input === 'string' && asciiLowercase(input.trim()) === 'auto') {
					return { value: 'auto' };
				}
				return schema.color['~standard'].validate(input);
			},
		},
	} satisfies StandardSchemaV1<ColorValue | 'auto', ColorComputedValue | 'auto'>,

	color: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<ColorComputedValue> {
				if (typeof input !== 'string') {
					return { issues: [{ message: 'Expected a CSS color string' }] };
				}
				const representation = input.trim();
				if (representation === 'currentColor') {
					return { value: representation };
				}
				const keyword = asciiLowercase(representation);
				if (systemColors.has(keyword)) {
					return { value: keyword as SystemColorValue };
				}
				const value = parse(representation);
				return value === null ? { issues: [{ message: 'Invalid CSS color' }] } : { value };
			},
		},
	} satisfies StandardSchemaV1<ColorValue, ColorComputedValue>,

	textDecorationLine: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<TextDecorationLines> {
				const value = typeof input === 'string' ? parseTextDecorationLines(tokens(input)) : null;
				return value === null
					? {
							issues: [
								{
									message:
										'Expected none, or underline, overline, line-through, and blink at most once each',
								},
							],
						}
					: { value };
			},
		},
	} satisfies StandardSchemaV1<TextDecorationLineValue, TextDecorationLines>,

	/** A color, where `currentcolor` matches in any case, as color keywords do. */
	textDecorationColor: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<ColorComputedValue> {
				if (typeof input === 'string' && asciiLowercase(input.trim()) === 'currentcolor') {
					return { value: 'currentColor' };
				}
				return schema.color['~standard'].validate(input);
			},
		},
	} satisfies StandardSchemaV1<ColorValue, ColorComputedValue>,
};

const propertySchemas = {
	color: schema.color,
	display: schema.enum('inline', 'block', 'flex'),
	flexDirection: schema.enum('row', 'column'),
	gap: schema.length,
	paddingTop: schema.length,
	paddingRight: schema.length,
	paddingBottom: schema.length,
	paddingLeft: schema.length,
	borderStyle: schema.enum('solid', 'double', 'dotted', 'dashed', 'none'),
	borderTopWidth: schema.borderWidth,
	borderRightWidth: schema.borderWidth,
	borderBottomWidth: schema.borderWidth,
	borderLeftWidth: schema.borderWidth,
	borderColor: schema.borderColor,
	backgroundColor: schema.color,
	accentColor: schema.accentColor,
	cursor: schema.enum(...CURSOR_KEYWORDS),
	fontWeight: schema.fontWeight,
	textDecorationLine: schema.textDecorationLine,
	textDecorationStyle: schema.enum(...TEXT_DECORATION_STYLES),
	textDecorationColor: schema.textDecorationColor,
} satisfies {
	[K in keyof StyleValues]: StandardSchemaV1<
		StyleValues[K]['representation'],
		StyleValues[K]['value']
	>;
};
