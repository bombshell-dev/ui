import {
	type Declaration,
	parseStyleAttribute,
	serializeDeclarations,
	serializeValue,
} from '@bomb.sh/css';

interface Entry extends Declaration {
	/** The declaration on its own, as CSS text. */
	text?: string;
}

/** Each shorthand's longhands. Other names map to themselves. */
const longhands = new Map<string, readonly string[]>();

function longhandsOf(name: string): readonly string[] {
	let names = longhands.get(name);
	if (names === undefined) {
		// Every property takes a CSS-wide keyword, and a shorthand sets all of its longhands to it.
		names = parseStyleAttribute(`${name}: inherit`).map(({ property }) => property);
		longhands.set(name, names);
	}
	return names;
}

/** An element's inline style, holding every declaration `@bomb.sh/css` understands. */
export class InlineStyle {
	/** Longhands and custom properties, in the order they were declared. */
	#entries = new Map<string, Entry>();
	/** The text to draw with, until a declaration changes. */
	#source: string | undefined;

	constructor(source = '') {
		this.replace(source);
	}

	replace(source: string): void {
		this.#entries = new Map(parseStyleAttribute(source).map((entry) => [entry.property, entry]));
		this.#source = source;
	}

	/** Applies one declaration, and reports whether it was valid. An empty value removes the property. */
	set(name: string, { value, important }: { value: string; important: boolean }): boolean {
		if (value.trim() === '') {
			const removed = longhandsOf(name).filter((longhand) => this.#entries.delete(longhand));
			this.#source = undefined;
			return removed.length > 0;
		}
		// Anything that would end the declaration makes the value invalid, so it can't add others.
		const declared = parseStyleAttribute(`${name}: ${value}${important ? ' !important' : ''}`);
		const names = longhandsOf(name);
		if (
			declared.length === 0 ||
			declared.some((entry) => entry.important !== important || !names.includes(entry.property))
		) {
			return false;
		}
		for (const entry of declared) {
			this.#entries.set(entry.property, entry);
		}
		this.#source = undefined;
		return true;
	}

	get(name: string): string {
		const entries = this.#select(name);
		if (
			entries === undefined ||
			entries.some((entry) => entry.important !== entries[0]!.important)
		) {
			return '';
		}
		if (entries.length === 1 && !entries[0]!.shorthand) {
			return serializeValue(entries[0]!.value);
		}
		const text = serializeDeclarations(entries.map((entry) => ({ ...entry, important: false })));
		// One declaration of the shorthand itself, or its longhands have no common value.
		return text.startsWith(`${name}: `) ? text.slice(name.length + 2, -1) : '';
	}

	isImportant(name: string): boolean {
		return this.#select(name)?.every((entry) => entry.important) ?? false;
	}

	/** As a browser's `style.cssText`. */
	get cssText(): string {
		return serializeDeclarations([...this.#entries.values()]);
	}

	/** Text that declares the same as `cssText`, without the cost of finding the shortest way to say it. */
	get source(): string {
		if (this.#source === undefined) {
			const entries = [...this.#entries.values()];
			this.#source = entries.some((entry) => entry.shorthand)
				? this.cssText
				: entries.map((entry) => (entry.text ??= serializeDeclarations([entry]))).join(' ');
		}
		return this.#source;
	}

	#select(name: string): Entry[] | undefined {
		const names = longhandsOf(name);
		const entries = names.map((longhand) => this.#entries.get(longhand));
		return names.length > 0 && entries.every((entry) => entry !== undefined) ? entries : undefined;
	}
}
