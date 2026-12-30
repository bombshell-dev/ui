import { asciiLowercase } from '../dom/ascii.ts';
import {
	type Element,
	Focusable,
	HTMLAnchorElement,
	HTMLDetailsElement,
	HTMLElement,
	HTMLInputElement,
	HTMLSummaryElement,
	type Node,
} from '../dom.ts';
import { isActuallyDisabled } from '../forms/disabled.ts';
import { parseTabIndex } from './parse-tab-index.ts';
import { isInClosedDetails } from '../html/details-content.ts';

export function isMainSummary(element: HTMLSummaryElement): boolean {
	const parent = element.parentElement;
	return (
		parent instanceof HTMLDetailsElement &&
		[...parent.children].find((child) => child instanceof HTMLSummaryElement) === element
	);
}

export function isEditable(element: HTMLElement | null): boolean {
	for (let node: Element | null = element; node; node = node.parentElement) {
		const value = node.getAttributeNS(null, 'contenteditable');
		if (value === null) continue;
		const state = asciiLowercase(value);
		if (state === 'false') return false;
		if (['', 'true', 'plaintext-only'].includes(state)) return true;
	}
	return false;
}

export function isFocusable(element: HTMLElement): boolean {
	if (!element.isConnected || isActuallyDisabled(element)) return false;
	for (let node: Node | null = element; node; node = node.parentNode) {
		if (node instanceof HTMLElement && node.inert) return false;
	}
	// Content a closed details hides isn't rendered, so it can't take focus.
	if (isInClosedDetails(element)) return false;
	if (
		element instanceof HTMLInputElement &&
		asciiLowercase(element.getAttributeNS(null, 'type') ?? '') === 'hidden'
	)
		return false;

	if (parseTabIndex(element.getAttributeNS(null, 'tabindex')) !== null) return true;
	const parent = element.parentElement;
	if (isEditable(element) && !isEditable(parent instanceof HTMLElement ? parent : null))
		return true;

	if (element instanceof HTMLAnchorElement) return element.hasAttributeNS(null, 'href');
	if (element instanceof HTMLSummaryElement) return isMainSummary(element);
	return element instanceof Focusable;
}
