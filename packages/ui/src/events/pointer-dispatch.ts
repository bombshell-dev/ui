/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	HTMLElement,
	isActuallyDisabled,
	isFocusable,
	setInputModality,
	transitionActiveElement,
	type Document,
	type Element,
} from '../dom.ts';
import { CELL } from '../css/cell.ts';
import { getUserAgentStates } from '../dom/element-state.ts';
import { setBeingActivated } from './active-state.ts';
import { dispatch } from './event-target.ts';
import type { NativePointerEvent, NativeWheelEvent } from './native-dispatch.ts';
import { MouseEvent, PointerEvent, WheelEvent, type PointerEventInit } from './ui-events.ts';

export interface PointerDispatchOptions {
	/** Find the element at a viewport cell. Without one, or when it finds nothing, the root element is the target. */
	elementFromPoint?(x: number, y: number): Element | null;
}

/** The only pointer a terminal has is a mouse. */
const POINTER = { pointerId: 1, pointerType: 'mouse', isPrimary: true } as const;

/**
 * Deliver one mouse's pointer events, compatibility mouse events, boundary
 * events and clicks, as the Pointer Events and UI Events specs order them.
 */
export function createPointerDispatch(
	document: Document,
	{ elementFromPoint }: PointerDispatchOptions = {},
): (event: NativePointerEvent | NativeWheelEvent) => boolean {
	// Inclusive ancestors of the element under the pointer, innermost first.
	let hovered: Element[] = [];
	let buttons = 0;
	// Set when pointerdown is cancelled, until every button is released.
	let preventMouseEvents = false;
	const pressedTargets = new Map<number, Element>();

	const fire = (target: Element, event: Event): boolean =>
		dispatch(target, { event, isTrusted: true });

	const init = (
		native: NativePointerEvent | NativeWheelEvent,
		options: PointerEventInit,
	): PointerEventInit => ({
		bubbles: true,
		cancelable: true,
		composed: true,
		view: document.defaultView ?? null,
		// CSS px at the centre of the cell, the point tty hit-tests at.
		clientX: (native.x + 0.5) * CELL.width,
		clientY: (native.y + 0.5) * CELL.height,
		screenX: (native.x + 0.5) * CELL.width,
		screenY: (native.y + 0.5) * CELL.height,
		buttons,
		altKey: native.altKey,
		ctrlKey: native.ctrlKey,
		metaKey: native.metaKey,
		shiftKey: native.shiftKey,
		...options,
	});

	const pointerInit = (
		native: NativePointerEvent | NativeWheelEvent,
		options: PointerEventInit,
	): PointerEventInit => ({
		...init(native, options),
		...POINTER,
		pressure: buttons === 0 ? 0 : 0.5,
	});

	const updateHover = (target: Element, native: NativePointerEvent | NativeWheelEvent): void => {
		const previous = hovered.find((element) => element.isConnected) ?? null;
		const next = inclusiveAncestors(target);
		// `:hover` follows the chain before boundary events run. Removing a node clears
		// its `hover`, so the chain is set again even when the target is unchanged.
		for (const element of hovered) {
			if (!next.includes(element)) {
				getUserAgentStates(element).delete('hover');
			}
		}
		for (const element of next) {
			getUserAgentStates(element).add('hover');
		}
		if (previous === target) {
			hovered = next;
			return;
		}
		const leaving = hovered.filter((element) => element.isConnected && !next.includes(element));
		const entering = next.filter((element) => !hovered.includes(element)).toReversed();
		hovered = next;

		const boundary = (Event: typeof PointerEvent | typeof MouseEvent, prefix: string): void => {
			const base = Event === PointerEvent ? pointerInit : init;
			const button = Event === PointerEvent ? -1 : 0;
			if (previous) {
				fire(previous, new Event(`${prefix}out`, base(native, { button, relatedTarget: target })));
				for (const element of leaving) {
					fire(
						element,
						new Event(
							`${prefix}leave`,
							base(native, { button, bubbles: false, cancelable: false, relatedTarget: target }),
						),
					);
				}
			}
			fire(target, new Event(`${prefix}over`, base(native, { button, relatedTarget: previous })));
			for (const element of entering) {
				fire(
					element,
					new Event(
						`${prefix}enter`,
						base(native, { button, bubbles: false, cancelable: false, relatedTarget: previous }),
					),
				);
			}
		};
		boundary(PointerEvent, 'pointer');
		boundary(MouseEvent, 'mouse');
	};

	const pointerDown = (target: Element, native: NativePointerEvent): boolean => {
		const button = native.button ?? 0;
		const bit = buttonBit(button);
		if (bit === 0 || buttons & bit) {
			return true;
		}
		setInputModality(document, 'pointer');
		const chorded = buttons !== 0;
		buttons |= bit;
		pressedTargets.set(button, target);
		// The primary button activates what it presses, disabled controls included, until it is released.
		if (button === 0) {
			setBeingActivated(document, { source: 'pointer', element: target });
		}

		// A second button changes the state of an active pointer, so it is a move.
		const type = chorded ? 'pointermove' : 'pointerdown';
		if (!fire(target, new PointerEvent(type, pointerInit(native, { button }))) && !chorded) {
			preventMouseEvents = true;
		}
		const focus =
			preventMouseEvents ||
			insideDisabledControl(target) ||
			fire(target, new MouseEvent('mousedown', init(native, { button, detail: 1 })));
		if (focus) {
			const focusable = inclusiveAncestors(target).find(
				(element) => element instanceof HTMLElement && isFocusable(element),
			);
			transitionActiveElement(document, focusable ?? null);
		}
		return focus;
	};

	const pointerUp = (target: Element, native: NativePointerEvent): boolean => {
		const button = native.button ?? 0;
		const bit = buttonBit(button);
		if (bit === 0 || !(buttons & bit)) {
			return true;
		}
		buttons &= ~bit;
		if (button === 0) {
			setBeingActivated(document, { source: 'pointer', element: null });
		}
		const type = buttons === 0 ? 'pointerup' : 'pointermove';
		fire(target, new PointerEvent(type, pointerInit(native, { button })));
		if (!preventMouseEvents && !insideDisabledControl(target)) {
			fire(target, new MouseEvent('mouseup', init(native, { button, detail: 1 })));
		}
		if (buttons === 0) {
			preventMouseEvents = false;
		}

		const pressed = pressedTargets.get(button);
		pressedTargets.delete(button);
		const clickTarget =
			pressed && inclusiveAncestors(target).find((element) => element.contains(pressed));
		if (!clickTarget || insideDisabledControl(clickTarget)) {
			return true;
		}
		return fire(
			clickTarget,
			new PointerEvent(
				button === 0 ? 'click' : 'auxclick',
				pointerInit(native, { button, detail: 1 }),
			),
		);
	};

	return (native) => {
		const target = elementFromPoint?.(native.x, native.y) ?? document.documentElement;
		if (!target) {
			return true;
		}
		updateHover(target, native);
		switch (native.type) {
			case 'pointermove': {
				const moved = fire(
					target,
					new PointerEvent('pointermove', pointerInit(native, { button: -1 })),
				);
				if (!preventMouseEvents) {
					fire(target, new MouseEvent('mousemove', init(native, { button: 0 })));
				}
				return moved;
			}
			case 'pointerdown':
				return pointerDown(target, native);
			case 'pointerup':
				return pointerUp(target, native);
			case 'wheel':
				return fire(
					target,
					new WheelEvent('wheel', {
						...init(native, { button: 0 }),
						deltaX: native.deltaX ?? 0,
						deltaY: native.deltaY ?? 0,
						deltaMode: native.deltaMode ?? WheelEvent.DOM_DELTA_LINE,
					}),
				);
		}
	};
}

/**
 * Disabled form controls get no mousedown, mouseup, click or auxclick, as in Chrome. They
 * still get pointer events, moves and boundary events.
 */
function insideDisabledControl(element: Element): boolean {
	return inclusiveAncestors(element).some(
		(ancestor) => ancestor instanceof HTMLElement && isActuallyDisabled(ancestor),
	);
}

function inclusiveAncestors(element: Element): Element[] {
	const ancestors: Element[] = [];
	for (let node: Element | null = element; node; node = node.parentElement) {
		ancestors.push(node);
	}
	return ancestors;
}

/** The `buttons` bit of each `button` value. Auxiliary and secondary swap places between them. */
const BUTTON_BITS: readonly number[] = [1, 4, 2, 8, 16];

/** The `buttons` bit for a `button` value, or 0 for an unknown button. */
function buttonBit(button: number): number {
	return BUTTON_BITS[button] ?? 0;
}
