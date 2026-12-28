import { asciiLowercase } from '../dom/ascii.ts';
import type { Element } from '../dom.ts';
import { HTML_NS } from '../dom/namespaces.ts';

/**
 * Elements meant for the user to interact with, such as links and form controls. A click on one
 * inside a label is its own and doesn't reach the label's control.
 * https://html.spec.whatwg.org/multipage/dom.html#interactive-content
 */
export function isInteractiveContent(element: Element): boolean {
	if (element.namespaceURI !== HTML_NS) {
		return false;
	}
	switch (element.localName) {
		case 'button':
		case 'details':
		case 'embed':
		case 'iframe':
		case 'label':
		case 'select':
		case 'textarea':
			return true;
		case 'a':
			return element.hasAttributeNS(null, 'href');
		case 'audio':
		case 'video':
			return element.hasAttributeNS(null, 'controls');
		case 'img':
			return element.hasAttributeNS(null, 'usemap');
		case 'input':
			return asciiLowercase(element.getAttributeNS(null, 'type') ?? '') !== 'hidden';
		default:
			return false;
	}
}
