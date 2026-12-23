import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type Node } from '../dom.ts';
import { traverse } from './traverse.ts';

function expectTraversal(nodes: Iterable<Node>, expected: Node[]): void {
	const iterator = nodes[Symbol.iterator]();
	const actual = expected.map(() => iterator.next().value);
	expect(actual).toEqual(expected);
	expect(iterator.next().done).toBe(true);
}

describe('traverse', () => {
	it('visits the document and all node types in preorder', () => {
		const document = createHTMLDocument(() => {});
		const parent = document.body!.appendChild(document.createElement('div'));
		const text = parent.appendChild(document.createTextNode('text'));
		const comment = parent.appendChild(document.createComment('comment'));
		const last = document.body!.appendChild(document.createElement('div'));

		expectTraversal(traverse(document), [
			document,
			document.doctype!,
			document.documentElement!,
			document.head!,
			document.body!,
			parent,
			text,
			comment,
			last,
		]);
	});

	it('wraps forward through a fragment and stops before revisiting the nested start', () => {
		const document = createHTMLDocument(() => {});
		const fragment = document.createDocumentFragment();
		const parent = fragment.appendChild(document.createElement('div'));
		const start = parent.appendChild(document.createElement('span'));
		const text = start.appendChild(document.createTextNode('text'));
		const comment = fragment.appendChild(document.createComment('comment'));
		const last = fragment.appendChild(document.createElement('div'));
		const lastText = last.appendChild(document.createTextNode('last'));

		expectTraversal(traverse(start), [start, text, comment, last, lastText, fragment, parent]);
		expectTraversal(traverse(lastText), [lastText, fragment, parent, start, text, comment, last]);
	});

	it('wraps backward through deepest descendants and stops before revisiting the nested start', () => {
		const document = createHTMLDocument(() => {});
		const fragment = document.createDocumentFragment();
		const first = fragment.appendChild(document.createElement('div'));
		const nested = first.appendChild(document.createElement('span'));
		const text = nested.appendChild(document.createTextNode('text'));
		const comment = fragment.appendChild(document.createComment('comment'));
		const parent = fragment.appendChild(document.createElement('div'));
		const start = parent.appendChild(document.createElement('span'));
		const lastText = start.appendChild(document.createTextNode('after the start'));

		expectTraversal(traverse(start, { backward: true }), [
			start,
			parent,
			comment,
			text,
			nested,
			first,
			fragment,
			lastText,
		]);
		expectTraversal(traverse(fragment, { backward: true }), [
			fragment,
			lastText,
			start,
			parent,
			comment,
			text,
			nested,
			first,
		]);
	});

	it('stays within a detached element tree in both directions', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		const text = root.appendChild(document.createTextNode('text'));

		expectTraversal(traverse(root, { backward: false }), [root, text]);
		expectTraversal(traverse(text), [text, root]);
		expectTraversal(traverse(root, { backward: true }), [root, text]);
		expectTraversal(traverse(text, { backward: true }), [text, root]);
	});

	it.each([false, true])('yields a detached single node once with backward=%s', (backward) => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');

		expectTraversal(traverse(root, { backward }), [root]);
	});
});
