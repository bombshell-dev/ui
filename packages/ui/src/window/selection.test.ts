import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { createWindow } from './window.ts';

describe('Selection', () => {
	it('has an empty selection', () => {
		const document = createHTMLDocument(() => {});
		const selection = document.getSelection()!;
		expect(selection).toBe(document.getSelection());
		expect(selection.rangeCount).toBe(0);
		expect(selection.anchorNode).toBeNull();
	});

	it('gives each document its own selection', () => {
		const first = createHTMLDocument(() => {});
		const second = createHTMLDocument(() => {});
		expect(first.getSelection()).not.toBe(second.getSelection());
	});

	it('shares the document selection with its window', () => {
		const document = createHTMLDocument(() => {});
		const window = createWindow({
			document,
			requestAnimationFrame: () => 0,
			cancelAnimationFrame: () => {},
		});
		expect(window.getSelection()).toBe(document.getSelection());
	});
});
