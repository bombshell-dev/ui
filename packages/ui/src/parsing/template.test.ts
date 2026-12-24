import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, type HTMLTemplateElement, type Node } from '../dom.ts';

describe('HTMLTemplateElement', () => {
	it('skips its children when serializing', () => {
		const document = createHTMLDocument(() => {});
		const template = document.createElement('template') as HTMLTemplateElement;
		template.appendChild(document.createElement('b'));
		expect(template.outerHTML).toBe('<template></template>');
	});

	it("keeps contents in a document of their own, shared by the document's templates", () => {
		const document = createHTMLDocument(() => {});
		const created = document.createElement('template') as HTMLTemplateElement;
		const owner = created.content.ownerDocument;
		expect(owner).not.toBe(document);

		document.body!.innerHTML = '<template><p class="a">x<template></template></p></template>';
		const parsed = document.body!.firstChild as HTMLTemplateElement;
		const paragraph = parsed.content.firstChild!;
		const nested = paragraph.lastChild as HTMLTemplateElement;
		expect(parsed.ownerDocument).toBe(document);
		expect(parsed.content.ownerDocument).toBe(owner);
		expect(paragraph.ownerDocument).toBe(owner);
		expect(paragraph.firstChild!.ownerDocument).toBe(owner);
		expect(nested.ownerDocument).toBe(owner);
		expect(nested.content.ownerDocument).toBe(owner);
	});

	it('sends no notifications for edits to its contents', () => {
		const notify = vi.fn<(nodes: Iterable<Node>) => void>();
		const document = createHTMLDocument(notify);
		const template = document.createElement('template') as HTMLTemplateElement;
		document.body!.appendChild(template);
		const bold = document.createElement('b');
		notify.mockClear();
		template.innerHTML = '<p>x</p>';
		template.content.appendChild(bold);
		bold.textContent = 'y';
		expect(notify).not.toHaveBeenCalled();
	});
});
