/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import type {
	MouseDownEvent,
	MouseMoveEvent,
	MouseUpEvent,
	WheelEvent as TerminalWheelEvent,
} from '@bomb.sh/tty';
import {
	HTMLElement,
	isFocusable,
	MouseEvent,
	PointerEvent,
	transitionActiveElement,
	WheelEvent,
	type Element,
	type HTMLDocument,
	type MouseEventInit,
	type PointerEventInit,
} from './dom.ts';
import { dispatch } from './events.ts';

export type TerminalMouseEvent =
	| MouseDownEvent
	| MouseUpEvent
	| MouseMoveEvent
	| TerminalWheelEvent;

export interface PointerDispatch {
	(event: TerminalMouseEvent): void;
}

type Button = MouseDownEvent['button'];
type Release = MouseUpEvent['button'];

interface ButtonRelease {
	target: Element;
	init: MouseEventInit;
	released: Button;
}

/** `MouseEvent.button` values. */
const buttonNumbers: Record<Button, number> = { left: 0, middle: 1, right: 2 };
/** `MouseEvent.buttons` bits. */
const buttonBits: Record<Button, number> = { left: 1, right: 2, middle: 4 };

/**
 * Dispatches terminal mouse reports to the element under the pointer as trusted pointer events,
 * each followed by its compatibility mouse event.
 *
 * `hitTest` finds the element at a cell; points outside every box target the body. The dispatch
 * is stateful: it tracks pressed buttons (terminals report motion without the buttons held),
 * where each press started, and which element is hovered.
 */
export function createPointerDispatch(
	document: HTMLDocument,
	hitTest: (x: number, y: number) => Element | null,
): PointerDispatch {
	let buttons = 0;
	let hovered: Element | null = null;
	// A canceled pointerdown suppresses compatibility mouse events until the buttons are released.
	let suppressMouse = false;
	const pressed = new Map<Button, Element>();

	const fire = (target: Element, event: Event): boolean =>
		dispatch(target, { event, isTrusted: true });

	const hover = (target: Element, init: MouseEventInit): void => {
		const previous = hovered;
		if (target === previous) {
			return;
		}
		hovered = target;
		const left = previous?.isConnected ? ancestors(previous) : [];
		const entered = ancestors(target);
		const shared = new Set(left.filter((element) => entered.includes(element)));
		const leaving = left.filter((element) => !shared.has(element));
		const entering = entered.filter((element) => !shared.has(element)).toReversed();

		for (const Kind of [PointerEvent, MouseEvent]) {
			if (Kind === MouseEvent && suppressMouse) {
				continue;
			}
			const prefix = Kind === PointerEvent ? 'pointer' : 'mouse';
			const base = { ...init, buttons };
			const shape = Kind === PointerEvent ? pointerInit : (value: MouseEventInit) => value;
			const out = shape(boundary(base, { relatedTarget: target, bubbles: true }));
			const leave = shape(boundary(base, { relatedTarget: target, bubbles: false }));
			const over = shape(boundary(base, { relatedTarget: previous, bubbles: true }));
			const enter = shape(boundary(base, { relatedTarget: previous, bubbles: false }));
			if (previous?.isConnected) {
				fire(previous, new Kind(`${prefix}out`, out));
				for (const element of leaving) {
					fire(element, new Kind(`${prefix}leave`, leave));
				}
			}
			fire(target, new Kind(`${prefix}over`, over));
			for (const element of entering) {
				fire(element, new Kind(`${prefix}enter`, enter));
			}
		}
	};

	const release = ({ target, init, released }: ButtonRelease): void => {
		buttons &= ~buttonBits[released];
		const up = { ...init, buttons, detail: 1 };
		const type = buttons === 0 ? 'pointerup' : 'pointermove';
		fire(target, new PointerEvent(type, pointerInit(up)));
		if (!suppressMouse) {
			fire(target, new MouseEvent('mouseup', up));
		}
		if (buttons === 0) {
			suppressMouse = false;
		}

		const start = pressed.get(released);
		pressed.delete(released);
		const clicked = start?.isConnected ? commonAncestor(start, target) : null;
		if (clicked) {
			const click = released === 'left' ? 'click' : 'auxclick';
			fire(clicked, new PointerEvent(click, { ...pointerInit(up), detail: 1 }));
		}
	};

	return (event) => {
		const target = hitTest(event.x, event.y) ?? document.body ?? document.documentElement;
		if (!target) {
			return;
		}
		const init: MouseEventInit = {
			screenX: event.x,
			screenY: event.y,
			clientX: event.x,
			clientY: event.y,
			altKey: event.alt === true,
			ctrlKey: event.ctrl === true,
			shiftKey: event.shift === true,
			bubbles: true,
			cancelable: true,
			composed: true,
		};

		if (event.type === 'wheel') {
			hover(target, init);
			fire(
				target,
				new WheelEvent('wheel', {
					...init,
					buttons,
					deltaY: event.direction === 'up' ? -1 : 1,
					deltaMode: WheelEvent.DOM_DELTA_LINE,
				}),
			);
			return;
		}

		if (event.type === 'mousemove') {
			hover(target, init);
			// Terminals report no button for plain motion, so `button` is always -1 here.
			const move = { ...init, button: -1, buttons };
			fire(target, new PointerEvent('pointermove', pointerInit(move)));
			if (!suppressMouse) {
				fire(target, new MouseEvent('mousemove', move));
			}
			return;
		}

		if (event.type === 'mousedown') {
			const button = buttonNumbers[event.button];
			hover(target, init);
			const first = buttons === 0;
			buttons |= buttonBits[event.button];
			const press = { ...init, button, buttons, detail: 1 };
			const type = first ? 'pointerdown' : 'pointermove';
			if (!fire(target, new PointerEvent(type, pointerInit(press))) && first) {
				suppressMouse = true;
			}
			// Focus moves unless a mousedown listener cancels it; a suppressed mousedown cannot.
			if (suppressMouse || fire(target, new MouseEvent('mousedown', press))) {
				focusFrom(document, target);
			}
			pressed.set(event.button, target);
			return;
		}

		hover(target, init);
		// Older protocols report one release for every held button.
		for (const released of releasedButtons(event.button, pressed)) {
			release({ target, init: { ...init, button: buttonNumbers[released] }, released });
		}
	};
}

/** The mouse is pointer 1. Pointer events carry no click count; `click` sets its own. */
function pointerInit(init: MouseEventInit): PointerEventInit {
	return {
		...init,
		detail: 0,
		pointerId: 1,
		pointerType: 'mouse',
		isPrimary: true,
		pressure: init.buttons ? 0.5 : 0,
	};
}

function releasedButtons(button: Release, pressed: ReadonlyMap<Button, Element>): Button[] {
	return button === 'release' ? [...pressed.keys()] : [button];
}

/** over/out bubble and can be canceled; enter/leave do neither. */
function boundary(
	init: MouseEventInit,
	{ relatedTarget, bubbles }: { relatedTarget: Element | null; bubbles: boolean },
): MouseEventInit {
	return { ...init, relatedTarget, bubbles, cancelable: bubbles, detail: 0 };
}

/** `element` and its ancestor elements, innermost first. */
function ancestors(element: Element): Element[] {
	const chain: Element[] = [];
	for (let node: Element | null = element; node; node = node.parentElement) {
		chain.push(node);
	}
	return chain;
}

function commonAncestor(a: Element, b: Element): Element | null {
	const chain = new Set(ancestors(a));
	for (const element of ancestors(b)) {
		if (chain.has(element)) {
			return element;
		}
	}
	return null;
}

/** Mousedown focuses the nearest focusable ancestor, or clears focus when there is none. */
function focusFrom(document: HTMLDocument, target: Element): void {
	for (const element of ancestors(target)) {
		if (element instanceof HTMLElement && isFocusable(element)) {
			transitionActiveElement(document, element);
			return;
		}
	}
	transitionActiveElement(document, null);
}
