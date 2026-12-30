import { asciiLowercase } from '../dom/ascii.ts';
import { findElement } from '../dom/traverse.ts';
import { Element, FormControl, HTMLElement, type HTMLFormElement } from '../dom.ts';
import { isFocusable } from '../focus/focusable.ts';
import { activation, type Activatable, type ActivationBehavior } from '../events/activation.ts';
import { fireSyntheticClick } from '../events/synthetic-click.ts';
import { isInteractiveContent } from '../html/interactive-content.ts';
import { isActuallyDisabled } from './disabled.ts';
import type { MouseEvent } from '../events/ui-events.ts';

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
				// A disabled control takes no click, and a label already forwarding one, such as to a control
				// inside another label that names this one's control, doesn't forward it again.
				if (
					!control ||
					!(target instanceof Element) ||
					isActuallyDisabled(control) ||
					forwarding.has(this)
				) {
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
				const {
					altKey = false,
					ctrlKey = false,
					metaKey = false,
					shiftKey = false,
				} = event as Partial<MouseEvent>;
				forwarding.add(this);
				try {
					fireSyntheticClick(control, {
						isTrusted: event.isTrusted,
						modifiers: { altKey, ctrlKey, metaKey, shiftKey },
					});
				} finally {
					forwarding.delete(this);
				}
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

/** Labels whose click is being forwarded to their control. */
const forwarding = new WeakSet<HTMLLabelElement>();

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
