/* oxlint-disable bombshell-dev/no-generic-error -- The DOM spec requires TypeError from supports() and on illegal invocation. */
import type { Element } from './dom.ts';

const ASCII_WHITESPACE = /[\t\n\f\r ]/;
const ASCII_WHITESPACE_RUN = /[\t\n\f\r ]+/;

interface TokenListState {
	readonly element: Element;
	readonly localName: string;
	/** The attribute value `tokens` was parsed from. */
	source: string | null;
	tokens: string[];
}

const states = new WeakMap<DOMTokenList, TokenListState>();

/**
 * A live ordered set of tokens in an element's attribute: https://dom.spec.whatwg.org/#interface-domtokenlist
 */
export class DOMTokenList {
	readonly [index: number]: string;
	declare [Symbol.iterator]: () => ArrayIterator<string>;
	declare keys: () => ArrayIterator<number>;
	declare values: () => ArrayIterator<string>;
	declare entries: () => ArrayIterator<[number, string]>;
	declare forEach: (
		callback: (value: string, index: number, list: DOMTokenList) => void,
		thisArg?: unknown,
	) => void;

	constructor(element: Element, localName: string) {
		const state: TokenListState = { element, localName, source: null, tokens: [] };
		states.set(this, state);
		const list = new Proxy(this, {
			get(target, key, receiver) {
				if (isArrayIndex(key)) {
					return read(state)[Number(key)];
				}
				return Reflect.get(target, key, receiver);
			},
			has(target, key) {
				if (isArrayIndex(key) && Number(key) < read(state).length) {
					return true;
				}
				return Reflect.has(target, key);
			},
			getOwnPropertyDescriptor(target, key) {
				if (isArrayIndex(key)) {
					const token = read(state)[Number(key)];
					if (token !== undefined) {
						return { value: token, writable: false, enumerable: true, configurable: true };
					}
				}
				return Reflect.getOwnPropertyDescriptor(target, key);
			},
			ownKeys(target) {
				const indices = read(state).map((_, index) => `${index}`);
				return [...indices, ...Reflect.ownKeys(target)];
			},
			set(target, key, value, receiver) {
				if (isArrayIndex(key)) {
					return false;
				}
				return Reflect.set(target, key, value, receiver);
			},
			defineProperty(target, key, descriptor) {
				if (isArrayIndex(key)) {
					return false;
				}
				return Reflect.defineProperty(target, key, descriptor);
			},
			deleteProperty(target, key) {
				if (isArrayIndex(key)) {
					return Number(key) >= read(state).length;
				}
				return Reflect.deleteProperty(target, key);
			},
			preventExtensions() {
				// Live indices must remain able to appear and disappear.
				return false;
			},
		});
		states.set(list, state);
		return list;
	}

	get length(): number {
		return read(stateOf(this)).length;
	}

	get value(): string {
		const { element, localName } = stateOf(this);
		return element.getAttributeNS(null, localName) ?? '';
	}

	set value(value: string) {
		const { element, localName } = stateOf(this);
		element.setAttributeNS(null, localName, value);
	}

	item(index: number): string | null {
		return read(stateOf(this))[index >>> 0] ?? null;
	}

	contains(token: string): boolean {
		return read(stateOf(this)).includes(`${token}`);
	}

	add(...tokens: string[]): void {
		const state = stateOf(this);
		const added = tokens.map(validate);
		update(state, [...new Set([...read(state), ...added])]);
	}

	remove(...tokens: string[]): void {
		const state = stateOf(this);
		const removed = tokens.map(validate);
		update(
			state,
			read(state).filter((token) => !removed.includes(token)),
		);
	}

	toggle(token: string, force?: boolean): boolean {
		const state = stateOf(this);
		const toggled = validate(token);
		const tokens = read(state);
		if (tokens.includes(toggled)) {
			if (force) {
				return true;
			}
			update(
				state,
				tokens.filter((existing) => existing !== toggled),
			);
			return false;
		}
		if (!(force ?? true)) {
			return false;
		}
		update(state, [...tokens, toggled]);
		return true;
	}

	replace(token: string, newToken: string): boolean {
		const state = stateOf(this);
		if (`${token}` === '' || `${newToken}` === '') {
			throw new DOMException('The token must not be empty', 'SyntaxError');
		}
		const replaced = validate(token);
		const replacement = validate(newToken);
		const tokens = read(state);
		if (!tokens.includes(replaced)) {
			return false;
		}
		update(state, [
			...new Set(tokens.map((existing) => (existing === replaced ? replacement : existing))),
		]);
		return true;
	}

	supports(_token: string): boolean {
		throw new TypeError(`${stateOf(this).localName} attribute has no supported tokens`);
	}

	toString(): string {
		return this.value;
	}
}

for (const key of ['keys', 'values', 'entries', 'forEach', Symbol.iterator] as const) {
	Object.defineProperty(DOMTokenList.prototype, key, {
		value: Array.prototype[key],
		writable: true,
		configurable: true,
	});
}

Object.defineProperty(DOMTokenList.prototype, Symbol.toStringTag, {
	value: 'DOMTokenList',
	configurable: true,
});

function stateOf(list: DOMTokenList): TokenListState {
	const state = states.get(list);
	if (!state) {
		throw new TypeError('Illegal invocation');
	}
	return state;
}

/** Runs the ordered set parser on the attribute value, reusing the last result while the value is unchanged. */
function read(state: TokenListState): string[] {
	const source = state.element.getAttributeNS(null, state.localName);
	if (source !== state.source) {
		state.source = source;
		state.tokens = [...new Set((source ?? '').split(ASCII_WHITESPACE_RUN).filter(Boolean))];
	}
	return state.tokens;
}

/** Runs the update steps: https://dom.spec.whatwg.org/#concept-dtl-update */
function update(state: TokenListState, tokens: string[]): void {
	const { element, localName } = state;
	if (tokens.length === 0 && !element.hasAttributeNS(null, localName)) {
		return;
	}
	element.setAttributeNS(null, localName, tokens.join(' '));
}

function validate(value: unknown): string {
	const token = `${value}`;
	if (token === '') {
		throw new DOMException('The token must not be empty', 'SyntaxError');
	}
	if (ASCII_WHITESPACE.test(token)) {
		throw new DOMException('The token must not contain whitespace', 'InvalidCharacterError');
	}
	return token;
}

function isArrayIndex(key: PropertyKey): key is string {
	return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < 2 ** 32 - 1;
}
