/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	HTMLElement,
	isFocusable,
	transitionActiveElement,
	type Document,
	type Element,
} from './dom.ts';
import { dispatch } from './events.ts';
import type { NativePointerEvent, NativeWheelEvent } from './dispatch.ts';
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
): (event: NativePointerEvent | NativeWheelEvent) => void {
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
		clientX: native.x,
		clientY: native.y,
		screenX: native.x,
		screenY: native.y,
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
		if (previous === target) {
			return;
		}
		const next = inclusiveAncestors(target);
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

	const pointerDown = (target: Element, native: NativePointerEvent): void => {
		const button = native.button ?? 0;
		const bit = buttonBit(button);
		if (bit === 0 || buttons & bit) {
			return;
		}
		const chorded = buttons !== 0;
		buttons |= bit;
		pressedTargets.set(button, target);

		// A second button changes the state of an active pointer, so it is a move.
		const type = chorded ? 'pointermove' : 'pointerdown';
		if (!fire(target, new PointerEvent(type, pointerInit(native, { button }))) && !chorded) {
			preventMouseEvents = true;
		}
		const focus =
			preventMouseEvents ||
			fire(target, new MouseEvent('mousedown', init(native, { button, detail: 1 })));
		if (focus) {
			const focusable = inclusiveAncestors(target).find(
				(element) => element instanceof HTMLElement && isFocusable(element),
			);
			transitionActiveElement(document, focusable ?? null);
		}
	};

	const pointerUp = (target: Element, native: NativePointerEvent): void => {
		const button = native.button ?? 0;
		const bit = buttonBit(button);
		if (bit === 0 || !(buttons & bit)) {
			return;
		}
		buttons &= ~bit;
		const type = buttons === 0 ? 'pointerup' : 'pointermove';
		fire(target, new PointerEvent(type, pointerInit(native, { button })));
		if (!preventMouseEvents) {
			fire(target, new MouseEvent('mouseup', init(native, { button, detail: 1 })));
		}
		if (buttons === 0) {
			preventMouseEvents = false;
		}

		const pressed = pressedTargets.get(button);
		pressedTargets.delete(button);
		const clickTarget =
			pressed && inclusiveAncestors(target).find((element) => element.contains(pressed));
		if (clickTarget) {
			fire(
				clickTarget,
				new PointerEvent(
					button === 0 ? 'click' : 'auxclick',
					pointerInit(native, { button, detail: 1 }),
				),
			);
		}
	};

	return (native) => {
		const target = elementFromPoint?.(native.x, native.y) ?? document.documentElement;
		if (!target) {
			return;
		}
		updateHover(target, native);
		switch (native.type) {
			case 'pointermove':
				fire(target, new PointerEvent('pointermove', pointerInit(native, { button: -1 })));
				if (!preventMouseEvents) {
					fire(target, new MouseEvent('mousemove', init(native, { button: 0 })));
				}
				break;
			case 'pointerdown':
				pointerDown(target, native);
				break;
			case 'pointerup':
				pointerUp(target, native);
				break;
			case 'wheel':
				fire(
					target,
					new WheelEvent('wheel', {
						...init(native, { button: 0 }),
						deltaX: native.deltaX ?? 0,
						deltaY: native.deltaY ?? 0,
						deltaMode: native.deltaMode ?? WheelEvent.DOM_DELTA_LINE,
					}),
				);
				break;
		}
	};
}

function inclusiveAncestors(element: Element): Element[] {
	const ancestors: Element[] = [];
	for (let node: Element | null = element; node; node = node.parentElement) {
		ancestors.push(node);
	}
	return ancestors;
}

/** The `buttons` bit for a `button` value, or 0 for an unknown button. */
function buttonBit(button: number): number {
	switch (button) {
		case 0:
			return 1;
		// Auxiliary and secondary swap places in `buttons`.
		case 1:
			return 4;
		case 2:
			return 2;
		case 3:
			return 8;
		case 4:
			return 16;
		default:
			return 0;
	}
}
