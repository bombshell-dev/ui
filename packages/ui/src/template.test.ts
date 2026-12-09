import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, HTMLTemplateElement, type Node } from './dom.ts';

describe('HTMLTemplateElement', () => {
	it('parses innerHTML into its contents, not its children', () => {
		const document = createHTMLDocument(() => {});
		const template = document.createElement('template') as HTMLTemplateElement;
		template.innerHTML = '<b>x</b>';
		expect(template.childNodes).toHaveLength(0);
		expect(template.content.firstChild?.nodeName).toBe('B');
		expect(template.innerHTML).toBe('<b>x</b>');
	});

	it('serializes its contents and skips its children', () => {
		const document = createHTMLDocument(() => {});
		const template = document.createElement('template') as HTMLTemplateElement;
		template.appendChild(document.createElement('b'));
		expect(template.outerHTML).toBe('<template></template>');
		template.content.appendChild(document.createElement('i'));
		expect(template.outerHTML).toBe('<template><i></i></template>');
	});

	it('parses nested templates into their own contents', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.innerHTML = '<template><p>a<template><i>b</i></template></p></template>';
		const outer = host.firstChild as HTMLTemplateElement;
		expect(outer).toBeInstanceOf(HTMLTemplateElement);
		expect(outer.childNodes).toHaveLength(0);
		const inner = outer.content.firstChild!.lastChild as HTMLTemplateElement;
		expect(inner.content.firstChild?.textContent).toBe('b');
		expect(host.innerHTML).toBe('<template><p>a<template><i>b</i></template></p></template>');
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

	it("moves its contents to the new document's contents owner when it moves", () => {
		const document = createHTMLDocument(() => {});
		const other = createHTMLDocument(() => {});
		const template = document.createElement('template') as HTMLTemplateElement;
		template.innerHTML = '<b>x</b>';
		other.body!.appendChild(template);
		const owner = (other.createElement('template') as HTMLTemplateElement).content.ownerDocument;
		expect(template.content.ownerDocument).toBe(owner);
		expect(template.content.firstChild!.ownerDocument).toBe(owner);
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
