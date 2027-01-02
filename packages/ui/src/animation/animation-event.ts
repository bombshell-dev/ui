/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import type { EventOptions } from '../dom.ts';

export interface AnimationEventInit extends EventOptions {
	animationName?: string;
	elapsedTime?: number;
	pseudoElement?: string;
}

/**
 * Fired at an element when one of its CSS animations starts, repeats, ends or is canceled.
 * https://drafts.csswg.org/css-animations-1/#interface-animationevent
 */
export class AnimationEvent extends Event {
	static {
		Object.defineProperty(this.prototype, Symbol.toStringTag, {
			value: 'AnimationEvent',
			configurable: true,
		});
	}

	readonly #animationName: string;
	readonly #elapsedTime: number;
	readonly #pseudoElement: string;

	constructor(type: string, options: AnimationEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('AnimationEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.#animationName = domString(options.animationName);
		this.#elapsedTime = finite(options.elapsedTime ?? 0, 'elapsedTime');
		this.#pseudoElement = domString(options.pseudoElement);
	}

	get animationName(): string {
		return this.#animationName;
	}

	get elapsedTime(): number {
		return this.#elapsedTime;
	}

	get pseudoElement(): string {
		return this.#pseudoElement;
	}
}

export interface TransitionEventInit extends EventOptions {
	propertyName?: string;
	elapsedTime?: number;
	pseudoElement?: string;
}

/**
 * Fired at an element when one of its CSS transitions is created, starts, ends or is canceled.
 * https://drafts.csswg.org/css-transitions-1/#interface-transitionevent
 */
export class TransitionEvent extends Event {
	static {
		Object.defineProperty(this.prototype, Symbol.toStringTag, {
			value: 'TransitionEvent',
			configurable: true,
		});
	}

	readonly #propertyName: string;
	readonly #elapsedTime: number;
	readonly #pseudoElement: string;

	constructor(type: string, options: TransitionEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('TransitionEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.#propertyName = domString(options.propertyName);
		this.#elapsedTime = finite(options.elapsedTime ?? 0, 'elapsedTime');
		this.#pseudoElement = domString(options.pseudoElement);
	}

	get propertyName(): string {
		return this.#propertyName;
	}

	get elapsedTime(): number {
		return this.#elapsedTime;
	}

	get pseudoElement(): string {
		return this.#pseudoElement;
	}
}

/** A WebIDL `DOMString` dictionary member that defaults to empty: `null` is the string "null". */
function domString(value: unknown): string {
	return value === undefined ? '' : `${value as string}`;
}

/** A WebIDL `double`, which must be finite. */
export function finite(value: unknown, name: string): number {
	const number = Number(value);
	if (!Number.isFinite(number)) {
		throw new TypeError(`${name} must be a finite number`);
	}
	return number;
}
