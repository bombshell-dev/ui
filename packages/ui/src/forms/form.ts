/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import {
	HTMLButtonElement,
	HTMLElement,
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
	resetInput,
	resetTextArea,
} from '../dom.ts';
import { dispatch } from '../events/event-target.ts';
import { fireSyntheticClick } from '../events/synthetic-click.ts';
import { isActuallyDisabled } from './disabled.ts';
import { SubmitEvent } from './submit-event.ts';
import { resetSelect } from './selectedness.ts';
import { inclusiveDescendants } from '../dom/traverse.ts';
import type { Element } from '../dom.ts';

/**
 * Submit `form` from `submitter`, the button that submitted it or else the form.
 * https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#concept-form-submit
 */
export let submitForm: (form: HTMLFormElement, submitter: HTMLElement) => void;

export class HTMLFormElement extends HTMLElement {
	get name(): string {
		return this.getAttributeNS(null, 'name') ?? '';
	}

	set name(value: string) {
		this.setAttributeNS(null, 'name', `${value}`);
	}

	#locked = false;
	#firingSubmissionEvents = false;

	/**
	 * Submits the form as its submit button would, `submitter` or else the form itself: it fires a
	 * cancelable `submit` event. Nothing navigates in a terminal, so that event is where an app
	 * handles the submission.
	 * https://html.spec.whatwg.org/multipage/forms.html#dom-form-requestsubmit
	 */
	requestSubmit(submitter: HTMLElement | null = null): void {
		if (submitter !== null) {
			if (!isSubmitButton(submitter)) {
				throw new TypeError('The submitter must be a submit button');
			}
			if (submitter.form !== this) {
				throw new DOMException('The submitter is not owned by this form', 'NotFoundError');
			}
		}
		submitForm(this, submitter ?? this);
	}

	/**
	 * Submits the form without firing `submit` or validating it. All that is left after that is
	 * navigating, which a terminal doesn't do, so this does nothing.
	 */
	submit(): void {}

	static {
		submitForm = (form, submitter) => {
			// A form can't navigate unless it is connected.
			if (!form.isConnected || form.#firingSubmissionEvents) {
				return;
			}
			form.#firingSubmissionEvents = true;
			try {
				// Interactive validation comes with constraint validation.
				const event = new SubmitEvent('submit', {
					bubbles: true,
					cancelable: true,
					submitter: submitter === form ? null : submitter,
				});
				dispatch(form, { event, isTrusted: true });
			} finally {
				form.#firingSubmissionEvents = false;
			}
		};
	}

	/**
	 * Fires a cancelable `reset` event, then resets every control the form owns.
	 * https://html.spec.whatwg.org/multipage/forms.html#concept-form-reset
	 */
	reset(): void {
		if (this.#locked) {
			return;
		}
		this.#locked = true;
		try {
			const event = new Event('reset', { bubbles: true, cancelable: true });
			if (!dispatch(this, { event, isTrusted: true })) {
				return;
			}
			for (const control of ownedControls(this)) {
				if (control instanceof HTMLInputElement) {
					resetInput(control);
				} else if (control instanceof HTMLSelectElement) {
					resetSelect(control);
				} else {
					resetTextArea(control);
				}
			}
		} finally {
			this.#locked = false;
		}
	}
}

/** Buttons that submit their form owner when activated. */
export function isSubmitButton(element: Element): element is HTMLButtonElement | HTMLInputElement {
	if (element instanceof HTMLButtonElement) {
		return element.type === 'submit';
	}
	return (
		element instanceof HTMLInputElement && (element.type === 'submit' || element.type === 'image')
	);
}

/** Input types that stop Enter from submitting a form that has no submit button, when it has two. */
const blocksImplicitSubmission = new Set([
	'text',
	'search',
	'url',
	'tel',
	'email',
	'password',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'number',
]);

/**
 * What Enter in a form's field does: click the form's first submit button, unless it is disabled, or
 * with no submit button, submit a form that has only one field like this one.
 * https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission
 */
export function implicitlySubmit(form: HTMLFormElement, event: { isTrusted: boolean }): void {
	const owned = [...inclusiveDescendants(form.getRootNode())].filter(
		(node): node is HTMLButtonElement | HTMLInputElement =>
			(node instanceof HTMLButtonElement || node instanceof HTMLInputElement) && node.form === form,
	);
	const defaultButton = owned.find(isSubmitButton);
	if (defaultButton) {
		if (!isActuallyDisabled(defaultButton)) {
			fireSyntheticClick(defaultButton, { isTrusted: event.isTrusted });
		}
		return;
	}
	const fields = owned.filter(
		(control) => control instanceof HTMLInputElement && blocksImplicitSubmission.has(control.type),
	);
	if (fields.length <= 1) {
		submitForm(form, form);
	}
}

/** The resettable controls whose form owner is `form`, in tree order. */
type ResettableControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function ownedControls(form: HTMLFormElement): ResettableControl[] {
	return [...inclusiveDescendants(form.getRootNode())].filter(
		(node) =>
			(node instanceof HTMLInputElement ||
				node instanceof HTMLSelectElement ||
				node instanceof HTMLTextAreaElement) &&
			node.form === form,
	) as ResettableControl[];
}
