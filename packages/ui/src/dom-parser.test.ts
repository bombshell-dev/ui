import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, type HTMLDocument, HTMLTemplateElement, type Node } from './dom.ts';
import { DOMParser } from './dom-parser.ts';

describe('DOMParser', () => {
	it('parses text/html into a document whose nodes adopt into the document they move to', () => {
		const notify = vi.fn<(nodes: Iterable<Node>) => void>();
		const document = createHTMLDocument(notify);
		const parsed = new DOMParser().parseFromString(
			'<p class="a">x</p>',
			'text/html',
		) as HTMLDocument;
		const paragraph = parsed.body!.firstChild!;
		expect(paragraph.ownerDocument).toBe(parsed);
		notify.mockClear();
		document.body!.appendChild(paragraph);
		expect(paragraph.ownerDocument).toBe(document);
		expect(paragraph.firstChild!.ownerDocument).toBe(document);
		expect(notify).toHaveBeenCalled();
	});

	it('keeps template contents out of the parsed document', () => {
		const parsed = new DOMParser().parseFromString(
			'<template><b>x</b></template>',
			'text/html',
		) as HTMLDocument;
		const template = parsed.head!.firstChild as HTMLTemplateElement;
		expect(template).toBeInstanceOf(HTMLTemplateElement);
		expect(template.content.ownerDocument).not.toBe(parsed);
		expect(template.content.firstChild!.ownerDocument).toBe(template.content.ownerDocument);
	});

	it("parses innerHTML in the document's quirks mode", () => {
		const quirks = new DOMParser().parseFromString('', 'text/html');
		const standards = new DOMParser().parseFromString('<!DOCTYPE html>', 'text/html');
		expect(quirks.compatMode).toBe('BackCompat');
		expect(standards.compatMode).toBe('CSS1Compat');
		for (const [document, nested] of [
			[quirks, true],
			[standards, false],
		] as const) {
			const host = document.createElement('div');
			host.innerHTML = '<p><table></table>';
			expect(host.firstChild!.firstChild?.nodeName === 'TABLE').toBe(nested);
		}
	});

	it('rejects XML types it cannot parse and types outside the enum', () => {
		const parser = new DOMParser();
		for (const type of ['text/xml', 'application/xml', 'application/xhtml+xml', 'image/svg+xml']) {
			expect(() => parser.parseFromString('<a/>', type)).toThrow(
				expect.objectContaining({ name: 'NotSupportedError' }),
			);
		}
		expect(() => parser.parseFromString('', 'text/plain')).toThrow(TypeError);
	});
});
