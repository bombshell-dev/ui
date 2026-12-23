import type { Attr } from '../../dom.ts';
import { domSteps } from '../steps.ts';
import { queueMutationRecord } from '../mutation-observer.ts';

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
	if (attr.localName === 'style') {
		element.style.cssText = value ?? '';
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
