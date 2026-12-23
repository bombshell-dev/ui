/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import type { EventOptions } from '../dom.ts';
import { getModifierState } from './modifiers.ts';

export interface KeyboardEventInit extends EventOptions {
	key?: string;
	code?: string;
	keyCode?: number;
	charCode?: number;
	location?: number;
	repeat?: boolean;
	isComposing?: boolean;
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
}

export class KeyboardEvent extends Event {
	static readonly DOM_KEY_LOCATION_STANDARD = 0;
	static readonly DOM_KEY_LOCATION_LEFT = 1;
	static readonly DOM_KEY_LOCATION_RIGHT = 2;
	static readonly DOM_KEY_LOCATION_NUMPAD = 3;

	readonly DOM_KEY_LOCATION_STANDARD = KeyboardEvent.DOM_KEY_LOCATION_STANDARD;
	readonly DOM_KEY_LOCATION_LEFT = KeyboardEvent.DOM_KEY_LOCATION_LEFT;
	readonly DOM_KEY_LOCATION_RIGHT = KeyboardEvent.DOM_KEY_LOCATION_RIGHT;
	readonly DOM_KEY_LOCATION_NUMPAD = KeyboardEvent.DOM_KEY_LOCATION_NUMPAD;

	readonly #keyCode: number;
	readonly #charCode: number;
	readonly key: string;
	readonly code: string;
	readonly location: number;
	readonly repeat: boolean;
	readonly isComposing: boolean;
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;

	constructor(type: string, options: KeyboardEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('KeyboardEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.key = options.key === undefined ? '' : `${options.key}`;
		this.code = options.code === undefined ? '' : `${options.code}`;
		this.#keyCode = (options.keyCode ?? 0) >>> 0;
		this.#charCode = (options.charCode ?? 0) >>> 0;
		this.location = (options.location ?? 0) >>> 0;
		this.repeat = Boolean(options.repeat);
		this.isComposing = Boolean(options.isComposing);
		this.altKey = Boolean(options.altKey);
		this.ctrlKey = Boolean(options.ctrlKey);
		this.metaKey = Boolean(options.metaKey);
		this.shiftKey = Boolean(options.shiftKey);
	}

	get keyCode(): number {
		return this.#keyCode;
	}

	get charCode(): number {
		return this.#charCode;
	}

	getModifierState(key: string): boolean {
		return getModifierState(this, key);
	}
}
