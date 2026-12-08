// The innerHTML setter's @clack/ui-specific behavior; parsing itself is covered by WPT.
import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, HTMLDivElement, XMLDocument, type Element, type Node } from './dom.ts';

describe('innerHTML setter', () => {
	it('builds the same element classes as createElement', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('section');
		host.innerHTML = '<div id="a">text</div>';
		expect(host.firstChild).toBeInstanceOf(HTMLDivElement);
		expect(host.firstChild?.ownerDocument).toBe(document);
	});

	it('keeps names the parser produces that createElementNS would reject or split', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.innerHTML = '<foo:bar a:b="1"></foo:bar>';
		const element = host.firstChild as unknown as {
			localName: string;
			prefix: string | null;
			attributes: ArrayLike<{ name: string; prefix: string | null }>;
		};
		expect(element.localName).toBe('foo:bar');
		expect(element.prefix).toBeNull();
		expect(element.attributes[0]).toMatchObject({ name: 'a:b', prefix: null });
	});

	it("adopts parsed nodes and their attributes into the element's document", () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.innerHTML = '<p class="a"><b>text</b></p>';
		const paragraph = host.firstChild as Element;
		expect(paragraph.ownerDocument).toBe(document);
		expect(paragraph.getAttributeNode('class')?.ownerDocument).toBe(document);
		expect(paragraph.firstChild?.ownerDocument).toBe(document);
		expect(paragraph.firstChild?.firstChild?.ownerDocument).toBe(document);
	});

	it('notifies for the swap only, not for the parsed nodes beneath it', () => {
		const notify = vi.fn<(nodes: Iterable<Node>) => void>();
		const document = createHTMLDocument(notify);
		const host = document.body!;
		host.innerHTML = '<p>old</p>';
		notify.mockClear();
		host.innerHTML = '<div id="top"><span class="nested">hi</span></div>';
		const notified = new Set(notify.mock.calls.flatMap(([nodes]) => [...nodes]));
		const top = host.firstChild!;
		const nested = top.firstChild!;
		expect(notified.has(host)).toBe(true);
		expect(notified.has(top)).toBe(true);
		expect(notified.has(nested)).toBe(false);
		expect(notified.has(nested.firstChild!)).toBe(false);
	});

	it('sends no notifications when parsing fails', () => {
		const notify = vi.fn<(nodes: Iterable<Node>) => void>();
		const document = createHTMLDocument(notify);
		const host = document.body!;
		notify.mockClear();
		expect(() => {
			host.innerHTML = '<p>lost<template>x</template>';
		}).toThrow(expect.objectContaining({ name: 'NotSupportedError' }));
		expect(notify).not.toHaveBeenCalled();
	});

	it('treats null as the empty string', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.innerHTML = '<b>x</b>';
		host.innerHTML = null;
		expect(host.childNodes).toHaveLength(0);
	});

	it('leaves the children in place when parsing fails', () => {
		const document = createHTMLDocument(() => {});
		const host = document.createElement('div');
		host.innerHTML = '<b>kept</b>';
		expect(() => {
			host.innerHTML = '<p>lost<template>x</template>';
		}).toThrow(expect.objectContaining({ name: 'NotSupportedError' }));
		expect(host.innerHTML).toBe('<b>kept</b>');
	});

	it('rejects what @clack/ui cannot represent', () => {
		const document = createHTMLDocument(() => {});
		const unsupported = expect.objectContaining({ name: 'NotSupportedError' });
		expect(() => {
			document.createElement('template').innerHTML = 'x';
		}).toThrow(unsupported);
		expect(() => {
			document.createElementNS(null, 'plain').innerHTML = 'x';
		}).toThrow(unsupported);
		expect(() => {
			new XMLDocument(() => {}).createElementNS('http://www.w3.org/1999/xhtml', 'div').innerHTML =
				'x';
		}).toThrow(unsupported);
	});
});
