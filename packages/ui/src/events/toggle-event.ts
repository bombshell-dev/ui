/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import type { EventOptions } from '../dom.ts';

export interface ToggleEventInit extends EventOptions {
	oldState?: string;
	newState?: string;
}

/** Fired after a `<details>` opens or closes, with its state before and after: `open` or `closed`. */
export class ToggleEvent extends Event {
	readonly oldState: string;
	readonly newState: string;

	constructor(type: string, options: ToggleEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('ToggleEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.oldState = `${options.oldState ?? ''}`;
		this.newState = `${options.newState ?? ''}`;
	}
}
