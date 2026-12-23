import {
	HTMLElement,
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
	resetInput,
	resetTextArea,
} from '../dom.ts';
import { dispatch } from '../events/event-target.ts';
import { resetSelect } from './selectedness.ts';
import { inclusiveDescendants } from '../dom/traverse.ts';

export class HTMLFormElement extends HTMLElement {
	get name(): string {
		return this.getAttributeNS(null, 'name') ?? '';
	}

	set name(value: string) {
		this.setAttributeNS(null, 'name', `${value}`);
	}

	#locked = false;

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
