/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for bad arguments. */
import type { Element } from './dom.ts';

const owners = new WeakMap<object, { element: Element; attribute: string }>();

function isArrayIndex(key: PropertyKey): key is string {
	return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < 2 ** 32 - 1;
}

const ASCII_WHITESPACE = /[\t\n\f\r ]+/;

/** https://dom.spec.whatwg.org/#concept-ordered-set-parser */
function parseOrderedSet(value: string): string[] {
	return [...new Set(value.split(ASCII_WHITESPACE).filter(Boolean))];
}

/** https://dom.spec.whatwg.org/#dom-domtokenlist-add, step 1 */
function validate(token: string): void {
	if (token === '') {
		throw new DOMException('The token must not be empty', 'SyntaxError');
	}
	if (/[\t\n\f\r ]/.test(token)) {
		throw new DOMException('The token must not contain whitespace', 'InvalidCharacterError');
	}
}

/**
 * The set of space-separated tokens in one of an element's attributes, such as `classList` for
 * `class`. It reads the attribute each time, so it always matches it.
 * https://dom.spec.whatwg.org/#interface-domtokenlist
 */
export class DOMTokenList {
	readonly [index: number]: string;

	/** Use `element.classList`. */
	constructor(element: Element, attribute: string) {
		// Indices read the live token set, as a supported property index does.
		const list = new Proxy(this, {
			get(target, key, receiver) {
				return isArrayIndex(key)
					? (target.item(Number(key)) ?? undefined)
					: Reflect.get(target, key, receiver);
			},
			has(target, key) {
				return isArrayIndex(key) ? Number(key) < target.length : Reflect.has(target, key);
			},
			getOwnPropertyDescriptor(target, key) {
				const token = isArrayIndex(key) ? target.item(Number(key)) : null;
				return token === null
					? Reflect.getOwnPropertyDescriptor(target, key)
					: { value: token, writable: false, enumerable: true, configurable: true };
			},
			ownKeys(target) {
				return [...[...target.keys()].map(String), ...Reflect.ownKeys(target)];
			},
			set(target, key, value, receiver) {
				return isArrayIndex(key) ? false : Reflect.set(target, key, value, receiver);
			},
			defineProperty(target, key, descriptor) {
				return isArrayIndex(key) ? false : Reflect.defineProperty(target, key, descriptor);
			},
		});
		owners.set(this, { element, attribute });
		owners.set(list, { element, attribute });
		return list;
	}

	get length(): number {
		return tokensOf(this).length;
	}

	get value(): string {
		return ownerOf(this).element.getAttributeNS(null, ownerOf(this).attribute) ?? '';
	}

	set value(value: string) {
		ownerOf(this).element.setAttributeNS(null, ownerOf(this).attribute, `${value}`);
	}

	item(index: number): string | null {
		return tokensOf(this)[index >>> 0] ?? null;
	}

	contains(token: string): boolean {
		return tokensOf(this).includes(`${token}`);
	}

	add(...tokens: string[]): void {
		const added = tokens.map(String);
		added.forEach(validate);
		const set = tokensOf(this);
		for (const token of added) {
			if (!set.includes(token)) set.push(token);
		}
		update(this, set);
	}

	remove(...tokens: string[]): void {
		const removed = tokens.map(String);
		removed.forEach(validate);
		update(
			this,
			tokensOf(this).filter((token) => !removed.includes(token)),
		);
	}

	/** https://dom.spec.whatwg.org/#dom-domtokenlist-toggle */
	toggle(token: string, force?: boolean): boolean {
		const name = `${token}`;
		validate(name);
		const set = tokensOf(this);
		if (set.includes(name)) {
			if (force === undefined || !force) {
				update(
					this,
					set.filter((other) => other !== name),
				);
				return false;
			}
			return true;
		}
		if (force === undefined || force) {
			update(this, [...set, name]);
			return true;
		}
		return false;
	}

	/** https://dom.spec.whatwg.org/#dom-domtokenlist-replace */
	replace(token: string, newToken: string): boolean {
		const [from, to] = [`${token}`, `${newToken}`];
		// Both are checked for emptiness before either is checked for whitespace.
		if (from === '' || to === '') {
			throw new DOMException('The token must not be empty', 'SyntaxError');
		}
		validate(from);
		validate(to);
		const set = tokensOf(this);
		if (!set.includes(from)) {
			return false;
		}
		// The first of either token takes the new one's place; every other copy goes.
		const replaced: string[] = [];
		for (const other of set) {
			if (other !== from && other !== to) {
				replaced.push(other);
			} else if (!replaced.includes(to)) {
				replaced.push(to);
			}
		}
		update(this, replaced);
		return true;
	}

	/** `class` defines no supported tokens. */
	supports(_token: string): never {
		throw new TypeError(`${ownerOf(this).attribute} has no supported tokens`);
	}

	toString(): string {
		return this.value;
	}

	*[Symbol.iterator](): IterableIterator<string> {
		yield* tokensOf(this);
	}

	*keys(): IterableIterator<number> {
		yield* tokensOf(this).keys();
	}

	*values(): IterableIterator<string> {
		yield* tokensOf(this);
	}

	*entries(): IterableIterator<[number, string]> {
		yield* tokensOf(this).entries();
	}

	forEach(
		callback: (value: string, index: number, list: DOMTokenList) => void,
		thisArg?: unknown,
	): void {
		tokensOf(this).forEach((value, index) => callback.call(thisArg, value, index, this));
	}

	get [Symbol.toStringTag](): string {
		return 'DOMTokenList';
	}
}

function ownerOf(list: DOMTokenList): { element: Element; attribute: string } {
	const owner = owners.get(list);
	if (!owner) {
		throw new TypeError('Illegal invocation');
	}
	return owner;
}

function tokensOf(list: DOMTokenList): string[] {
	return parseOrderedSet(list.value);
}

/** https://dom.spec.whatwg.org/#concept-dtl-update */
function update(list: DOMTokenList, tokens: string[]): void {
	const { element, attribute } = ownerOf(list);
	if (!element.hasAttributeNS(null, attribute) && tokens.length === 0) {
		return;
	}
	element.setAttributeNS(null, attribute, tokens.join(' '));
}
