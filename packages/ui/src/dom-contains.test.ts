import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from './dom.ts';

describe('Node.contains', () => {
	it('includes the receiver and its descendants, but not its ancestors', () => {
		const document = createHTMLDocument(() => {});
		const parent = document.body!.appendChild(document.createElement('div'));
		const child = parent.appendChild(document.createElement('span'));

		expect(document.contains(document)).toBe(true);
		expect(parent.contains(parent)).toBe(true);
		expect(document.contains(child)).toBe(true);
		expect(parent.contains(child)).toBe(true);
		expect(child.contains(parent)).toBe(false);
		expect(parent.contains(document)).toBe(false);
	});

	it('excludes siblings and nodes in another document', () => {
		const document = createHTMLDocument(() => {});
		const first = document.body!.appendChild(document.createElement('div'));
		const second = document.body!.appendChild(document.createElement('div'));
		const other = createHTMLDocument(() => {});

		expect(first.contains(second)).toBe(false);
		expect(second.contains(first)).toBe(false);
		expect(document.contains(other.body)).toBe(false);
		expect(other.contains(first)).toBe(false);
	});

	it('follows detached subtree ancestry within a document fragment', () => {
		const document = createHTMLDocument(() => {});
		const fragment = document.createDocumentFragment();
		const parent = fragment.appendChild(document.createElement('div'));
		const text = parent.appendChild(document.createTextNode('detached'));

		expect(fragment.contains(fragment)).toBe(true);
		expect(fragment.contains(text)).toBe(true);
		expect(parent.contains(text)).toBe(true);
		expect(parent.contains(fragment)).toBe(false);
		expect(document.contains(fragment)).toBe(false);
		expect(document.contains(text)).toBe(false);
	});

	it('supports text, comment, and document type nodes as receivers and descendants', () => {
		const document = createHTMLDocument(() => {});
		const text = document.body!.appendChild(document.createTextNode('text'));
		const comment = document.body!.appendChild(document.createComment('comment'));
		const doctype = document.doctype!;

		for (const node of [text, comment, doctype]) {
			expect(node.contains(node)).toBe(true);
			expect(document.contains(node)).toBe(true);
			expect(node.contains(document)).toBe(false);
		}
		expect(text.contains(comment)).toBe(false);
		expect(comment.contains(text)).toBe(false);
	});

	it('does not treat attribute ownership as tree ancestry', () => {
		const document = createHTMLDocument(() => {});
		const element = document.body!;
		const attribute = document.createAttribute('title');
		element.setAttributeNode(attribute);

		expect(attribute.contains(attribute)).toBe(true);
		expect(element.contains(attribute)).toBe(false);
		expect(document.contains(attribute)).toBe(false);
		expect(attribute.contains(element)).toBe(false);
	});

	it('updates containment after removing and reinserting a subtree', () => {
		const document = createHTMLDocument(() => {});
		const source = document.body!.appendChild(document.createElement('div'));
		const destination = document.body!.appendChild(document.createElement('div'));
		const moved = source.appendChild(document.createElement('span'));
		const text = moved.appendChild(document.createTextNode('moved'));

		expect(source.contains(text)).toBe(true);
		expect(destination.contains(text)).toBe(false);
		source.removeChild(moved);
		expect(source.contains(text)).toBe(false);
		expect(document.contains(text)).toBe(false);
		expect(moved.contains(text)).toBe(true);
		destination.appendChild(moved);
		expect(source.contains(text)).toBe(false);
		expect(destination.contains(text)).toBe(true);
		expect(document.contains(text)).toBe(true);
	});

	it('returns false for null and explicit undefined', () => {
		const document = createHTMLDocument(() => {});

		expect(document.contains(null)).toBe(false);
		expect(Reflect.apply(document.contains, document, [undefined])).toBe(false);
	});

	it('requires an argument and rejects values that are not Nodes', () => {
		const document = createHTMLDocument(() => {});

		expect(() => Reflect.apply(document.contains, document, [])).toThrow(TypeError);
		for (const value of [true, 1, 'body', {}, [], new EventTarget(), { parentNode: document }]) {
			expect(() => Reflect.apply(document.contains, document, [value])).toThrow(TypeError);
		}
	});
});
