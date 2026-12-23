import { asciiLowercase } from '../dom/ascii.ts';
import { findElement } from '../dom/css-select.ts';
import { Element, FormControl, HTMLElement, type HTMLFormElement } from '../dom.ts';
import { isFocusable } from '../focus/focusable.ts';

export class HTMLLabelElement extends HTMLElement {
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
