/* oxlint-disable bombshell-dev/max-params -- Style setters take a property, value, and priority. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
import {
	parseStyleAttribute,
	serializeDeclarations,
	tokenize,
	type Declaration,
} from '@bomb.sh/css';
import type { names } from 'hueful';
import { asciiLowercase } from '../dom/ascii.ts';
import { PROPERTY_NAMES, type PropertyName } from './property-names.ts';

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
export type BorderWidthValue = '0px' | '1px' | 'thin' | 'medium' | 'thick';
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
export const CURSOR_KEYWORDS = [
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

/**
 * Sets a declaration block from its owner's `style` attribute, which then keeps its text as written rather than
 * taking the block's serialization.
 * https://drafts.csswg.org/cssom/#ref-for-concept-element-attributes-change-ext
 */
export let parseStyleAttributeInto: (style: StyleDeclaration, text: string) => void;

/**
 * An element's inline style, as CSSOM's `CSSStyleDeclaration`. `@bomb.sh/css` parses and serializes it, so it holds
 * every declaration css understands: shorthands expand to their longhands, and an invalid value changes nothing.
 * Each property css parses has an accessor under its dashed and camel-cased names.
 * https://drafts.csswg.org/cssom/#the-cssstyledeclaration-interface
 */
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its accessors.
export class StyleDeclaration {
	#declarations: Declaration[] = [];
	#changed: (cssText: string) => void;
	/** `changed` gets the declarations' new text, for the owner's `style` attribute. */
	constructor(changed: (cssText: string) => void = () => {}) {
		this.#changed = changed;
	}

	static {
		parseStyleAttributeInto = (style, text) => {
			style.#declarations = parseStyleAttribute(text);
		};
	}

	/** The number of longhands declared. */
	get length(): number {
		return this.#declarations.length;
	}

	/** The name of the longhand at `index`, in declaration order, or the empty string past the end. */
	item(index: number): string {
		return this.#declarations[index]?.property ?? '';
	}

	getPropertyValue(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyValue requires a property name');
		}
		const name = propertyName(`${property}`);
		const declared = this.#declared(name);
		if (declared === undefined) {
			return '';
		}
		// A shorthand serializes only when one value can express all of its longhands, at one priority.
		const text = serializeDeclarations(declared);
		const prefix = `${name}: `;
		if (!text.startsWith(prefix) || !text.endsWith(';')) {
			return '';
		}
		const value = text.slice(prefix.length, -1);
		return value.endsWith(IMPORTANT) ? value.slice(0, -IMPORTANT.length) : value;
	}

	getPropertyPriority(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('getPropertyPriority requires a property name');
		}
		const declared = this.#declared(propertyName(`${property}`));
		return declared?.every((declaration) => declaration.important) ? 'important' : '';
	}

	get cssText(): string {
		return serializeDeclarations(this.#declarations);
	}

	set cssText(text: string) {
		this.#declarations = parseStyleAttribute(`${text}`);
		this.#changed(this.cssText);
	}

	setProperty(property: string, value: string | null, priority: string | null = ''): void {
		if (arguments.length < 2) {
			throw new TypeError('setProperty requires a property name and value');
		}
		const name = propertyName(`${property}`);
		const normalValue = value === null ? '' : `${value}`;
		if (normalValue === '') {
			this.removeProperty(name);
			return;
		}
		const normalPriority = priority === null ? '' : asciiLowercase(`${priority}`);
		if (normalPriority !== '' && normalPriority !== 'important') {
			return;
		}
		const longhands = longhandsOf(name);
		if (longhands.length === 0 || !isOneValue(normalValue)) {
			return;
		}
		const important = normalPriority === 'important' ? IMPORTANT : '';
		const parsed = parseStyleAttribute(`${name}: ${normalValue}${important}`);
		if (parsed.length !== longhands.length) {
			return;
		}
		const before = this.cssText;
		// The new declarations go last, as a later declaration wins over an earlier one of its logical group
		// (`padding-inline-start` after `padding-left`), and a longhand set on its own no longer shares its
		// shorthand's `var()` value with the ones still declared through it.
		const replaced = new Set(parsed.map((declaration) => declaration.property));
		this.#declarations = [
			...this.#declarations.filter((declaration) => !replaced.has(declaration.property)),
			...parsed,
		];
		const after = this.cssText;
		if (after !== before) {
			this.#changed(after);
		}
	}

	/**
	 * Removes a declaration, or every longhand of a shorthand, and returns its old value.
	 * https://drafts.csswg.org/cssom/#dom-cssstyledeclaration-removeproperty
	 */
	removeProperty(property: string): string {
		if (arguments.length === 0) {
			throw new TypeError('removeProperty requires a property name');
		}
		const name = propertyName(`${property}`);
		const previous = this.getPropertyValue(name);
		const longhands = new Set(longhandsOf(name));
		const kept = this.#declarations.filter((declaration) => !longhands.has(declaration.property));
		if (kept.length !== this.#declarations.length) {
			this.#declarations = kept;
			this.#changed(this.cssText);
		}
		return previous;
	}

	/** The declarations of a property's longhands, or undefined unless every one of them is declared. */
	#declared(name: string): Declaration[] | undefined {
		const longhands = longhandsOf(name);
		const declared = longhands.flatMap((longhand) =>
			this.#declarations.filter(({ property }) => property === longhand),
		);
		return declared.length > 0 && declared.length === longhands.length ? declared : undefined;
	}

	static {
		for (const dashed of PROPERTY_NAMES) {
			// Web IDL gives each name its own getter and setter functions.
			for (const name of accessorNames(dashed)) {
				Object.defineProperty(StyleDeclaration.prototype, name, {
					get(this: StyleDeclaration) {
						return this.getPropertyValue(dashed);
					},
					set(this: StyleDeclaration, value: unknown) {
						this.setProperty(dashed, value === null ? '' : `${value}`);
					},
					configurable: true,
					enumerable: true,
				});
			}
		}
	}
}

/** A dashed property name in camel case, as `paddingLeft` or `WebkitTextSecurity`. */
type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}`
	? `${Head}${Capitalize<CamelCase<Tail>>}`
	: S;

type Accessors = {
	-readonly [
		Name in PropertyName as Name | CamelCase<Name> | Uncapitalize<CamelCase<Name>>
	]: string;
};

// Every property is an accessor under each of its names; this interface types them.
export interface StyleDeclaration extends Accessors {
	cssFloat: string;
}

const IMPORTANT = ' !important';

/** A property's name as declarations hold it: lowercase, except a custom property's, which keeps its case. */
function propertyName(property: string): string {
	return property.startsWith('--') ? property : asciiLowercase(property);
}

const longhandCache = new Map<string, readonly string[]>();

/** The longhands a property sets: itself for a longhand, none for a property css doesn't know. */
function longhandsOf(name: string): readonly string[] {
	let longhands = longhandCache.get(name);
	if (longhands === undefined) {
		longhands = /^-?-?[a-z_][\w-]*$/i.test(name)
			? parseStyleAttribute(`${name}: initial`).map(({ property }) => property)
			: [];
		longhandCache.set(name, longhands);
	}
	return longhands;
}

/**
 * Whether a value is one declaration's value: no semicolon, `!` or unmatched block end outside its blocks and
 * strings. A priority goes in `setProperty`'s own argument.
 */
function isOneValue(value: string): boolean {
	let depth = 0;
	for (const token of tokenize(value)) {
		if (
			depth === 0 &&
			(token.type === 'semicolon' || (token.type === 'delim' && token.value === '!'))
		) {
			return false;
		}
		if (token.type === '{' || token.type === '(' || token.type === '[' || token.type === 'function')
			depth++;
		if (token.type === '}' || token.type === ')' || token.type === ']') {
			if (depth === 0) return false;
			depth--;
		}
	}
	return true;
}

/**
 * A property's accessor names: its dashed name and its camel-cased one, as CSSOM gives them. A `-webkit-` property
 * also has a `webkit`-cased one, as `webkitTextSecurity`, and `float` has `cssFloat`.
 */
function accessorNames(dashed: string): string[] {
	const camel = dashed.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
	const names = [dashed, camel];
	if (dashed.startsWith('-webkit-')) {
		names.push(camel[0]!.toLowerCase() + camel.slice(1));
	}
	if (dashed === 'float') {
		names.push('cssFloat');
	}
	return names;
}
