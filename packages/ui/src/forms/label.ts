import { asciiLowercase } from '../dom/ascii.ts';
import { findElement } from '../dom/traverse.ts';
import { Element, FormControl, HTMLElement, type HTMLFormElement } from '../dom.ts';
import { isFocusable } from '../focus/focusable.ts';
import { activation, type Activatable, type ActivationBehavior } from '../events/activation.ts';
import { fireSyntheticClick } from '../events/synthetic-click.ts';
import { isInteractiveContent } from '../html/interactive-content.ts';

export class HTMLLabelElement extends HTMLElement implements Activatable {
	/** The form owner of the labeled control. */
	get form(): HTMLFormElement | null {
		const { control } = this;
		return control instanceof FormControl ? control.form : null;
	}

	get control(): HTMLElement | null {
		const id = this.getAttributeNodeNS(null, 'for');
		if (id) {
			if (id.value === '') {
				return null;
			}

			const root = this.getRootNode();
			const nodes = root instanceof Element ? [root] : root.childNodes;
			const target = findElement(nodes, (element) => element.id === id.value);

			return target instanceof HTMLElement && isLabelable(target) ? target : null;
		} else {
			return findElement([this], isLabelable) as HTMLElement;
		}
	}

	/**
	 * A click on a label clicks its control, unless it landed on the control or on other interactive
	 * content inside the label. A real click also focuses the control.
	 * https://html.spec.whatwg.org/multipage/forms.html#the-label-element
	 */
	[activation](): ActivationBehavior | null {
		return {
			activate: (event) => {
				const { control } = this;
				const target = event.target;
				if (!control || !(target instanceof Element)) {
					return;
				}
				for (let node: Element | null = target; node && node !== this; node = node.parentElement) {
					if (node === control || isInteractiveContent(node)) {
						return;
					}
				}
				if (event.isTrusted) {
					control.focus();
				}
				fireSyntheticClick(control, { isTrusted: event.isTrusted });
			},
		};
	}

	override focus(): void {
		if (isFocusable(this)) {
			super.focus();
		} else {
			this.control?.focus();
		}
	}
}

function isLabelable(element: Element): element is HTMLElement {
	if (element instanceof HTMLElement) {
		if (
			element.localName === 'input' &&
			asciiLowercase(element.getAttributeNS(null, 'type') ?? '') === 'hidden'
		) {
			return false;
		}
		return ['button', 'input', 'meter', 'output', 'progress', 'select', 'textarea'].includes(
			element.localName,
		);
	}
	return false;
}
