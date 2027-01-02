import type { Element } from '../dom.ts';
import { stateChanged } from '../css/style-document.ts';

/**
 * A set of state names on one element, matched by pseudo-classes. It has the
 * shape of the web's `CustomStateSet`, and a change restyles the element.
 *
 * Each element has one set the user agent writes, holding states such as
 * `focus` and `hover`. `ElementInternals.states` can later give authors a
 * second set of the same class, for `:state()`.
 */
export class CustomStateSet {
	readonly #element: Element;
	readonly #states = new Set<string>();

	constructor(element: Element) {
		this.#element = element;
	}

	get size(): number {
		return this.#states.size;
	}

	has(value: string): boolean {
		return this.#states.has(String(value));
	}

	add(value: string): this {
		const state = String(value);
		if (!this.#states.has(state)) {
			this.#states.add(state);
			this.#changed();
		}
		return this;
	}

	delete(value: string): boolean {
		const deleted = this.#states.delete(String(value));
		if (deleted) {
			this.#changed();
		}
		return deleted;
	}

	clear(): void {
		if (this.#states.size > 0) {
			this.#states.clear();
			this.#changed();
		}
	}

	forEach(
		callback: (value: string, key: string, set: CustomStateSet) => void,
		thisArg?: unknown,
	): void {
		for (const state of this.#states) {
			callback.call(thisArg, state, state, this);
		}
	}

	keys(): SetIterator<string> {
		return this.#states.keys();
	}

	values(): SetIterator<string> {
		return this.#states.values();
	}

	entries(): SetIterator<[string, string]> {
		return this.#states.entries();
	}

	[Symbol.iterator](): SetIterator<string> {
		return this.#states.values();
	}

	get [Symbol.toStringTag](): string {
		return 'CustomStateSet';
	}

	#changed(): void {
		stateChanged(this.#element);
		this.#element.ownerDocument.notify([this.#element]);
	}
}

/** States the user agent sets on an element: `active`, `checked`, `focus`, `focus-visible`, `hover`. */
export type UserAgentState =
	| 'active'
	| 'checked'
	| 'focus'
	| 'focus-visible'
	| 'hover'
	| 'indeterminate';

const userAgentStates = new WeakMap<Element, CustomStateSet>();

/** The set of states the user agent writes for `element`. */
export function getUserAgentStates(element: Element): CustomStateSet {
	let states = userAgentStates.get(element);
	if (!states) {
		states = new CustomStateSet(element);
		userAgentStates.set(element, states);
	}
	return states;
}

/** Whether the user agent has set `state` on `element`. */
export function hasUserAgentState(element: Element, state: UserAgentState): boolean {
	return userAgentStates.get(element)?.has(state) ?? false;
}
