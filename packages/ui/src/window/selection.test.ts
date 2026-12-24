import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../dom.ts';

describe('Selection', () => {
	it('has an empty selection', () => {
		const document = createHTMLDocument(() => {});
		const selection = document.getSelection()!;
		expect(selection).toBe(document.getSelection());
		expect(selection.rangeCount).toBe(0);
		expect(selection.anchorNode).toBeNull();
	});
});
