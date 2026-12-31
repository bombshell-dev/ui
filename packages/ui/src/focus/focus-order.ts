import { type Document, type Element, HTMLElement, HTMLInputElement } from '../dom.ts';
import { radioGroup } from '../forms/radio-group.ts';
import { isFocusable } from './focusable.ts';
import { parseTabIndex } from './parse-tab-index.ts';
import { traverse } from '../dom/traverse.ts';

/**
 * The element sequential focus navigation moves to from `from`, or from either end of the focus order
 * when nothing has focus. A radio button group is one stop: Tab lands on its checked radio button, or
 * with none checked, on the first one it meets, and leaving one of its radio buttons skips the rest.
 * https://html.spec.whatwg.org/multipage/interaction.html#sequential-navigation-search-algorithm
 */
export function incrementFocus(
	document: Document,
	{ from, direction }: { from: Element | null; direction: 1 | -1 },
): Element | null {
	const focusOrder = getFocusOrder(document);
	const { length } = focusOrder;
	if (length === 0) {
		return null;
	}
	let start = from ? focusOrder.indexOf(from as HTMLElement) : direction > 0 ? -1 : length;
	if (from && start < 0) {
		// From an element outside the focus order, start at the nearest one in tree order.
		// Tree order wraps around, so this finds one whenever the focus order isn't empty.
		const nearest = [...traverse(from, { backward: direction < 0 })].find(
			(node): node is HTMLElement => node instanceof HTMLElement && focusOrder.includes(node),
		);
		if (!nearest) {
			return null;
		}
		start = focusOrder.indexOf(nearest) - direction;
	}
	const leaving = from instanceof HTMLInputElement ? groupOf(from) : [];
	for (let step = 1; step <= length; step++) {
		const candidate = focusOrder[(((start + direction * step) % length) + length) % length]!;
		if (isTabStop(candidate, { focusOrder, leaving })) {
			return candidate;
		}
	}
	return null;
}

/** Whether Tab stops at `element`: a radio button only does as its group's one stop. */
function isTabStop(
	element: HTMLElement,
	{ focusOrder, leaving }: { focusOrder: HTMLElement[]; leaving: HTMLInputElement[] },
): boolean {
	if (!(element instanceof HTMLInputElement)) {
		return true;
	}
	const group = groupOf(element);
	if (group.length === 0) {
		return true;
	}
	if (leaving.includes(element)) {
		return false;
	}
	const checked = group.find((radio) => radio.checked && focusOrder.includes(radio));
	return !checked || checked === element;
}

/** The radio buttons in a named group, or none for anything else. */
function groupOf(input: HTMLInputElement): HTMLInputElement[] {
	return input.type === 'radio' ? radioGroup(input) : [];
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
