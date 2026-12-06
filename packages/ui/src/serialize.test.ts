// The innerHTML and outerHTML getters' @clack/ui-specific behavior; serialization itself is covered by WPT.
import { describe, expect, it } from 'vitest';
import { createHTMLDocument, XMLDocument } from './dom.ts';

describe('HTML serialization', () => {
	it('round-trips markup through the innerHTML setter and getter', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		const markup =
			'<p class="a">x &amp; y</p><!--note--><svg viewBox="0 0 1 1"><circle r="1"></circle></svg><br>';
		host.innerHTML = markup;
		expect(host.innerHTML).toBe(markup);
		expect(host.outerHTML).toBe(`<div>${markup}</div>`);
	});

	it('serializes processing instructions', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.appendChild(document.createProcessingInstruction('target', 'data'));
		expect(host.innerHTML).toBe('<?target data?>');
	});

	it('serializes a template element by its children', () => {
		const document = createHTMLDocument(() => {});
		const template = document.createElement('template');
		template.appendChild(document.createElement('b'));
		expect(template.outerHTML).toBe('<template><b></b></template>');
	});

	it('writes the prefix of elements outside the HTML, SVG, and MathML namespaces', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.appendChild(document.createElementNS('urn:example', 'x:item'));
		expect(host.innerHTML).toBe('<x:item></x:item>');
	});

	it('escapes noscript text, since documents never run script', () => {
		const document = createHTMLDocument(() => {});
		const noscript = document.createElement('noscript');
		noscript.appendChild(document.createTextNode('<&>'));
		expect(noscript.outerHTML).toBe('<noscript>&lt;&amp;&gt;</noscript>');
	});

	it('rejects XML documents', () => {
		const element = new XMLDocument(() => {}).createElementNS(
			'http://www.w3.org/1999/xhtml',
			'div',
		);
		const unsupported = expect.objectContaining({ name: 'NotSupportedError' });
		expect(() => element.innerHTML).toThrow(unsupported);
		expect(() => element.outerHTML).toThrow(unsupported);
	});
});
