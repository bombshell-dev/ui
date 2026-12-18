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

export type DisplayValue = 'inline' | 'flex';

export type FlexDirectionValue = 'row' | 'column';

export type LengthValue = `${number}px`;
export type BorderWidthValue = '0px' | '1px';
export type BorderStyleValue = 'solid' | 'none';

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
	borderTopWidth: StyleValue<number, BorderWidthValue>;
	borderRightWidth: StyleValue<number, BorderWidthValue>;
	borderBottomWidth: StyleValue<number, BorderWidthValue>;
	borderLeftWidth: StyleValue<number, BorderWidthValue>;
	borderColor: StyleValue<ColorComputedValue, ColorValue>;
	backgroundColor: StyleValue<ColorComputedValue, ColorValue>;
	accentColor: StyleValue<ColorComputedValue | 'auto', ColorValue | 'auto'>;
	cursor: StyleValue<CursorValue>;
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
		const key = styleProperty(`${property}`);
		return key === undefined ? '' : this.#getProperty(key);
	}

	getPropertyPriority(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyPriority requires a property name');
		}
		const key = styleProperty(`${property}`);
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
		const key = styleProperty(name);
		if (key === undefined) {
			return;
		}
		if (normalValue !== '' && normalPriority !== '' && normalPriority !== 'important') {
			return;
		}
		this.#setProperty(key, normalValue, normalPriority === 'important');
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

	set cursor(value: CursorValue | '') {
		this.#setProperty('cursor', value);
	}

	get cursor(): CursorValue | '' {
		return this.#getProperty('cursor');
	}

	#declare(declaration: string): void {
		const colon = declaration.indexOf(':');
		const key = colon === -1 ? undefined : styleProperty(declaration.slice(0, colon).trim());
		if (key === undefined) {
			return;
		}
		let value = declaration.slice(colon + 1).trim();
		const bang = value.lastIndexOf('!');
		const important = bang !== -1 && asciiLowercase(value.slice(bang + 1).trim()) === 'important';
		if (important) {
			value = value.slice(0, bang);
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
		const representation = value.trim() as StyleValues[K]['representation'];
		const result = propertySchemas[key]['~standard'].validate(
			representation,
		) as StandardSchemaV1.Result<StyleValues[K]['value']>;

		// ignore styles that can't be validated and converted;
		if (result.issues) {
			return false; //todo: issue warning.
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

function parseLength(representation: LengthValue): number | null {
	const value = Number(representation.slice(0, -2));
	return /^\d+px$/.test(representation) && Number.isSafeInteger(value) ? value : null;
}

function parseBorderWidth(representation: BorderWidthValue): number | null {
	const value = parseLength(representation);
	return value !== null && value <= 1 ? value : null;
}

const schema = {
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
				const value = typeof input === 'string' ? parseLength(input as LengthValue) : null;
				return value === null
					? { issues: [{ message: 'Expected a nonnegative whole-cell px length' }] }
					: { value };
			},
		},
	} satisfies StandardSchemaV1<LengthValue, number>,
	borderWidth: {
		'~standard': {
			version: 1,
			vendor: '@clack/ui',
			validate(input: unknown): StandardSchemaV1.Result<number> {
				const value =
					typeof input === 'string' ? parseBorderWidth(input as BorderWidthValue) : null;
				return value === null
					? { issues: [{ message: 'Expected a border width of 0px or 1px' }] }
					: { value };
			},
		},
	} satisfies StandardSchemaV1<BorderWidthValue, number>,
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
};

const propertySchemas = {
	color: schema.color,
	display: schema.enum('inline', 'flex'),
	flexDirection: schema.enum('row', 'column'),
	gap: schema.length,
	paddingTop: schema.length,
	paddingRight: schema.length,
	paddingBottom: schema.length,
	paddingLeft: schema.length,
	borderStyle: schema.enum('solid', 'none'),
	borderTopWidth: schema.borderWidth,
	borderRightWidth: schema.borderWidth,
	borderBottomWidth: schema.borderWidth,
	borderLeftWidth: schema.borderWidth,
	borderColor: schema.borderColor,
	backgroundColor: schema.color,
	accentColor: schema.accentColor,
	cursor: schema.enum(...CURSOR_KEYWORDS),
} satisfies {
	[K in keyof StyleValues]: StandardSchemaV1<
		StyleValues[K]['representation'],
		StyleValues[K]['value']
	>;
};
