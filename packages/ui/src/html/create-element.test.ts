import { describe, expect, it } from 'vitest';
import { createHTMLDocument, HTMLElement, HTMLUnknownElement } from '../dom.ts';
import { HTML_NS } from '../dom/namespaces.ts';

const document = createHTMLDocument(() => {});

function parse(name: string) {
	const container = document.createElement('div');
	container.innerHTML = `<${name}></${name}>`;
	return container.firstChild;
}

describe('element interfaces', () => {
	it.each(['kbd', 'code', 'em', 'strong', 'section', 'search', 'tt'])(
		'uses HTMLElement for %s, which has no interface of its own',
		(name) => {
			const element = document.createElement(name);
			expect(element.constructor).toBe(HTMLElement);
			expect(document.createElement(name.toUpperCase()).constructor).toBe(HTMLElement);
			expect(element.cloneNode().constructor).toBe(HTMLElement);
			expect(parse(name)!.constructor).toBe(HTMLElement);
		},
	);

	it.each(['my-key', 'x-', 'a-b-c', 'emotion-😍'])(
		'uses HTMLElement for the valid custom element name %s',
		(name) => {
			expect(document.createElement(name).constructor).toBe(HTMLElement);
			expect(parse(name)!.constructor).toBe(HTMLElement);
		},
	);

	it.each(['foo', 'blink', 'keygen', 'font-face', 'annotation-xml', 'å-bar'])(
		'uses HTMLUnknownElement for %s',
		(name) => {
			expect(document.createElement(name).constructor).toBe(HTMLUnknownElement);
		},
	);

	it('uses HTMLUnknownElement for a custom element name with uppercase letters', () => {
		expect(document.createElementNS(HTML_NS, 'foo-BAR').constructor).toBe(HTMLUnknownElement);
	});
});
