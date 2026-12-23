/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import type { EventOptions } from '../dom.ts';

export interface InputEventInit extends EventOptions {
	data?: string | null;
	inputType?: string;
	isComposing?: boolean;
}

export class InputEvent extends Event {
	readonly data: string | null;
	readonly inputType: string;
	readonly isComposing: boolean;

	constructor(type: string, options: InputEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('InputEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.data = options.data == null ? null : `${options.data}`;
		this.inputType = options.inputType === undefined ? '' : `${options.inputType}`;
		this.isComposing = Boolean(options.isComposing);
	}
}
