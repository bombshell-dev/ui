import { asciiLowercase } from '../dom/ascii.ts';
import { Disablable, Focusable, FormControl, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';
import { activation, type Activatable, type ActivationBehavior } from '../events/activation.ts';
import { KeyboardActivation } from '../events/keyboard-activation.ts';
import { isActuallyDisabled } from './disabled.ts';
import { submitForm } from '../dom.ts';

const buttonTypes = new Set(['submit', 'reset', 'button']);

export class HTMLButtonElement
	extends mixin(HTMLElement, [Disablable, Focusable, FormControl, KeyboardActivation])
	implements Activatable
{
	/** `submit`, `reset` or `button`; a missing or unknown `type` is `submit`. */
	get type(): string {
		const type = asciiLowercase(this.getAttributeNS(null, 'type') ?? '');
		return buttonTypes.has(type) ? type : 'submit';
	}

	set type(value: string) {
		this.setAttributeNS(null, 'type', `${value}`);
	}

	get value(): string {
		return this.getAttributeNS(null, 'value') ?? '';
	}

	set value(value: string) {
		this.setAttributeNS(null, 'value', `${value}`);
	}

	/**
	 * A submit button submits its form owner and a reset button resets it.
	 * https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element
	 */
	[activation](): ActivationBehavior {
		return {
			activate: () => {
				const { form, type } = this;
				if (isActuallyDisabled(this) || !form || !this.isConnected) {
					return;
				}
				if (type === 'submit') {
					submitForm(form, this);
				} else if (type === 'reset') {
					form.reset();
				}
			},
		};
	}
}
