import type { Attr, Element } from '../../dom.ts';
import { domSteps } from '../steps.ts';
import { queueMutationRecord } from '../mutation-observer.ts';
import { parseStyleAttributeInto } from '../../css/style.ts';

/** Whether `element.style` is writing its own `style` attribute, which then has nothing new to parse. */
let updatingStyle = false;

/**
 * Writes an element's inline style back to its `style` attribute, as CSSOM's "update style attribute" steps.
 * https://drafts.csswg.org/cssom/#update-style-attribute-for
 */
export function updateStyleAttribute(element: Element, cssText: string): void {
	updatingStyle = true;
	try {
		element.setAttribute('style', cssText);
	} finally {
		updatingStyle = false;
	}
}

/** Mirrors the DOM spec's attribute change steps: https://dom.spec.whatwg.org/#concept-element-attributes-change-ext */
// oxlint-disable-next-line bombshell-dev/max-params -- Mirrors the spec's attribute change steps (attribute, value, old value).
export function attributeChanged(attr: Attr, value: string | null, oldValue: string | null): void {
	const element = attr.ownerElement;
	if (element === null) {
		return;
	}
	queueMutationRecord({
		type: 'attributes',
		target: element,
		attributeName: attr.localName,
		attributeNamespace: attr.namespaceURI,
		oldValue,
	});
	if (attr.namespaceURI !== null) {
		return;
	}
	if (attr.localName === 'style' && !updatingStyle) {
		parseStyleAttributeInto(element.style, value ?? '');
	}
	const change = {
		name: attr.localName,
		value,
		toggled: (value === null) !== (oldValue === null),
	};
	for (const attributeChanged of domSteps.attributeChanged) {
		attributeChanged(element, change);
	}
}
