import { type Document, type Element, HTMLElement } from '../dom.ts';
import { isFocusable } from './focusable.ts';
import { parseTabIndex } from './parse-tab-index.ts';
import { traverse } from '../dom/traverse.ts';

export function incrementFocus(from: Element, direction: 1 | -1): Element | null {
	const focusOrder = getFocusOrder(from.ownerDocument);
	const start = focusOrder.indexOf(from as HTMLElement);

	if (start >= 0) {
		const index = (start + direction + focusOrder.length) % focusOrder.length;
		return focusOrder[index] ?? null;
	}

	const backward = direction < 0;
	for (const node of traverse(from, { backward })) {
		if (node instanceof HTMLElement && focusOrder.indexOf(node) >= 0) {
			return node;
		}
	}

	return null;
}

export function getFocusOrder(document: Document): HTMLElement[] {
	return document
		.querySelectorAll('*')
		.filter(
			(element): element is HTMLElement => element instanceof HTMLElement && isFocusable(element),
		)
		.map((element) => ({
			element,
			tabIndex: parseTabIndex(element.getAttributeNS(null, 'tabindex')) ?? 0,
		}))
		.filter(({ tabIndex }) => tabIndex >= 0)
		.toSorted((a, b) => {
			if (a.tabIndex === b.tabIndex) {
				return 0;
			}
			if (a.tabIndex === 0) {
				return 1;
			}
			if (b.tabIndex === 0) {
				return -1;
			}
			return a.tabIndex - b.tabIndex;
		})
		.map(({ element }) => element);
}
