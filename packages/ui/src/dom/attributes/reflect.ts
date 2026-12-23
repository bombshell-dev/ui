import type { Element } from '../../dom.ts';

/** Reflects a boolean attribute, which is true when present: https://html.spec.whatwg.org/#reflecting-content-attributes-in-idl-attributes */
export function setBooleanAttribute(
	element: Element,
	{ name, value }: { name: string; value: boolean },
): void {
	if (value) {
		element.setAttributeNS(null, name, '');
	} else {
		element.removeAttributeNS(null, name);
	}
}
