import {
	type Document,
	Element,
	HTMLAnchorElement,
	HTMLAudioElement,
	HTMLBodyElement,
	HTMLButtonElement,
	HTMLDetailsElement,
	HTMLDivElement,
	HTMLDocument,
	type HTMLElement,
	HTMLFieldSetElement,
	HTMLFormElement,
	HTMLHeadElement,
	HTMLHtmlElement,
	HTMLIFrameElement,
	HTMLInputElement,
	HTMLLabelElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLParagraphElement,
	HTMLSelectElement,
	HTMLSpanElement,
	HTMLSummaryElement,
	HTMLTemplateElement,
	HTMLTextAreaElement,
	HTMLTitleElement,
	HTMLUnknownElement,
	HTMLVideoElement,
	SVGElement,
} from '../dom.ts';
import { type ElementNamespace, HTML_NS, SVG_NS } from '../dom/namespaces.ts';

const HTML_ELEMENTS = new Map<string, typeof HTMLElement>([
	['html', HTMLHtmlElement],
	['head', HTMLHeadElement],
	['title', HTMLTitleElement],
	['body', HTMLBodyElement],
	['a', HTMLAnchorElement],
	['button', HTMLButtonElement],
	['input', HTMLInputElement],
	['select', HTMLSelectElement],
	['textarea', HTMLTextAreaElement],
	['option', HTMLOptionElement],
	['optgroup', HTMLOptGroupElement],
	['fieldset', HTMLFieldSetElement],
	['iframe', HTMLIFrameElement],
	['details', HTMLDetailsElement],
	['template', HTMLTemplateElement],
	['summary', HTMLSummaryElement],
	['label', HTMLLabelElement],
	['form', HTMLFormElement],
	['span', HTMLSpanElement],
	['div', HTMLDivElement],
	['p', HTMLParagraphElement],
	['audio', HTMLAudioElement],
	['video', HTMLVideoElement],
]);

/**
 * @internal
 * [Creates an element](https://dom.spec.whatwg.org/#concept-create-element) without validating its name.
 * `createElement` and `createElementNS` validate first; the HTML parser calls this directly.
 */
export function createElementUnchecked(
	document: Document,
	name: ElementNamespace & { localName: string },
): Element {
	if (name.namespaceURI === HTML_NS && document instanceof HTMLDocument) {
		const ElementConstructor = HTML_ELEMENTS.get(name.localName) ?? HTMLUnknownElement;
		return new ElementConstructor(document, name.localName, name);
	}
	if (name.namespaceURI === SVG_NS) {
		return new SVGElement(document, name.localName, name);
	}
	return new Element(document, name.localName, name);
}
