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
	HTMLElement,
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
	HTMLStyleElement,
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
	['style', HTMLStyleElement],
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

/** The elements HTML defines without an interface of their own, obsolete ones included. */
const PLAIN_HTML_ELEMENTS =
	'abbr acronym address article aside b basefont bdi bdo big center cite code dd dfn dt em figcaption figure footer header hgroup i kbd main mark nav nobr noembed noframes noscript plaintext rb rp rt rtc ruby s samp search section small strike strong sub sup tt u var wbr';
for (const localName of PLAIN_HTML_ELEMENTS.split(' ')) {
	HTML_ELEMENTS.set(localName, HTMLElement);
}

/** Names with a hyphen that SVG and MathML already use. */
const RESERVED_NAMES = new Set([
	'annotation-xml',
	'color-profile',
	'font-face',
	'font-face-src',
	'font-face-uri',
	'font-face-format',
	'font-face-name',
	'missing-glyph',
]);

/** https://html.spec.whatwg.org/multipage/custom-elements.html#valid-custom-element-name */
function isValidCustomElementName(name: string): boolean {
	return (
		/^[a-z][^A-Z\0\t\n\f\r />]*$/.test(name) && name.includes('-') && !RESERVED_NAMES.has(name)
	);
}

/** https://html.spec.whatwg.org/multipage/dom.html#elements-in-the-dom:element-interface */
function htmlElementInterface(localName: string): typeof HTMLElement {
	return (
		HTML_ELEMENTS.get(localName) ??
		(isValidCustomElementName(localName) ? HTMLElement : HTMLUnknownElement)
	);
}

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
		const ElementConstructor = htmlElementInterface(name.localName);
		return new ElementConstructor(document, name.localName, name);
	}
	if (name.namespaceURI === SVG_NS) {
		return new SVGElement(document, name.localName, name);
	}
	return new Element(document, name.localName, name);
}
