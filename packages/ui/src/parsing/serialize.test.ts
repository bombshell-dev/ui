// The innerHTML and outerHTML getters' @clack/ui-specific behavior; serialization itself is covered by WPT.
import { describe, expect, it } from 'vitest';
import { createHTMLDocument, XMLDocument } from '../dom.ts';

describe('HTML serialization', () => {
	it('writes the prefix of elements outside the HTML, SVG, and MathML namespaces', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.appendChild(document.createElementNS('urn:example', 'x:item'));
		expect(host.innerHTML).toBe('<x:item></x:item>');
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
