import {
	type Document,
	Element,
	FocusEvent,
	HTMLElement,
	type Node,
	nodeDocument,
} from '../dom.ts';
import { registerSteps } from '../dom/steps.ts';
import { getUserAgentStates, hasUserAgentState } from '../dom/element-state.ts';
import { stateChanged } from '../dom/selectors.ts';
import { dispatch } from '../events/event-target.ts';
import { isFocusable } from './focusable.ts';

const activeElements = new WeakMap<Document, Element>();

function setActiveElement(document: Document, element: Element | null): void {
	const current = activeElements.get(document);
	if (current) {
		getUserAgentStates(current).delete('focus');
	}
	if (element === null) {
		activeElements.delete(document);
	} else {
		activeElements.set(document, element);
		getUserAgentStates(element).add('focus');
	}
	// :focus-within follows the focused element and its ancestors.
	for (const changed of [current, element]) {
		for (let node: Node | null = changed ?? null; node instanceof Element; node = node.parentNode) {
			stateChanged(node);
		}
	}
}

/** Clear `hover` along the hovered chain inside `node`, which is a single path. */
function clearHover(node: Node): void {
	let hovered = node instanceof Element && hasUserAgentState(node, 'hover') ? node : null;
	while (hovered) {
		getUserAgentStates(hovered).delete('hover');
		hovered = [...hovered.children].find((child) => hasUserAgentState(child, 'hover')) ?? null;
	}
}

registerSteps({
	attributeChanged(element, { name, value }) {
		if (name !== 'inert' || value === null || !(element instanceof HTMLElement)) {
			return;
		}
		const document = element.ownerDocument;
		const activeElement = getActiveElement(document);
		if (activeElement && element.contains(activeElement)) {
			transitionActiveElement(document, null);
		}
	},
	// Removing the focused subtree clears focus without dispatching focus events.
	removed(node, parent) {
		const document = nodeDocument(parent);
		const activeElement = document ? getActiveElement(document) : null;
		if (document && activeElement && node.contains(activeElement)) {
			setActiveElement(document, null);
		}
		// A removed subtree is no longer under the pointer.
		clearHover(node);
	},
});

export function getActiveElement(document: Document): Element | null {
	return activeElements.get(document) ?? null;
}

export function transitionActiveElement(document: Document, to: Element | null): void {
	const current = getActiveElement(document);
	if (to === current) {
		return;
	}

	// Each focus flag change below requests its own render.
	setActiveElement(document, null);

	if (current !== null) {
		dispatch(current, {
			event: new FocusEvent('blur', { relatedTarget: to }),
			isTrusted: true,
		});

		const detected = getActiveElement(document);
		dispatch(current, {
			event: new FocusEvent('focusout', { relatedTarget: detected ? null : to }),
			isTrusted: true,
		});
		if (detected || getActiveElement(document)) {
			return;
		}
	}

	// Blur handlers can also remove or disable the intended target.
	if (to instanceof HTMLElement && !isFocusable(to)) {
		return;
	}
	setActiveElement(document, to);

	if (to !== null) {
		dispatch(to, {
			event: new FocusEvent('focus', { relatedTarget: current }),
			isTrusted: true,
		});
		if (getActiveElement(document) !== to) {
			return;
		}
		dispatch(to, {
			event: new FocusEvent('focusin', { relatedTarget: current }),
			isTrusted: true,
		});
	}
}
