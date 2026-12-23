import {
	HTMLButtonElement,
	HTMLElement,
	HTMLFieldSetElement,
	HTMLInputElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
} from '../dom.ts';

/** Whether a form control is disabled, itself or by a fieldset or optgroup. */
export function isActuallyDisabled(element: HTMLElement): boolean {
	if (element instanceof HTMLOptGroupElement) {
		return element.disabled;
	}
	if (element instanceof HTMLOptionElement) {
		const parent = element.parentNode;
		return element.disabled || (parent instanceof HTMLOptGroupElement && parent.disabled);
	}
	if (
		element instanceof HTMLButtonElement ||
		element instanceof HTMLInputElement ||
		element instanceof HTMLSelectElement ||
		element instanceof HTMLTextAreaElement
	) {
		if (element.disabled) return true;
		for (let node = element.parentNode; node; node = node.parentNode) {
			if (node instanceof HTMLFieldSetElement && node.disabled) {
				const legend = [...node.children].find(
					(child) => child instanceof HTMLElement && child.localName === 'legend',
				);
				if (!legend?.contains(element)) return true;
			}
		}
	}
	return false;
}
