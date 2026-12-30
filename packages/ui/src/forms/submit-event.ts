/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { HTMLElement, type EventOptions } from '../dom.ts';

export interface SubmitEventInit extends EventOptions {
	submitter?: HTMLElement | null;
}

/** The `submit` event a form fires before it is submitted, naming the button that submitted it. */
export class SubmitEvent extends Event {
	readonly submitter: HTMLElement | null;

	constructor(type: string, options: SubmitEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('SubmitEvent requires a type');
		}
		options ??= {};
		super(type, options);
		const submitter = options.submitter ?? null;
		if (submitter !== null && !(submitter instanceof HTMLElement)) {
			throw new TypeError('SubmitEvent submitter must be an HTMLElement');
		}
		this.submitter = submitter;
	}
}
