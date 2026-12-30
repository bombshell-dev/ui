/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	getActiveElement,
	getFocusOrder,
	incrementFocus,
	KeyboardEvent,
	setInputModality,
	transitionActiveElement,
	type Document,
	type KeyboardEventInit,
} from '../dom.ts';
import { dispatch } from './event-target.ts';
import { applyFocusedEdit } from '../editing/edit.ts';
import { setBeingActivated } from './active-state.ts';
import { runKeyboardDefault } from './keyboard-default.ts';
import { createPointerDispatch, type PointerDispatchOptions } from './pointer-dispatch.ts';

/** Dispatches a native event; returns false when a listener canceled its default action. */
export interface NativeEventDispatch {
	(event: NativeEvent): boolean;
}

export interface NativeDispatchOptions extends PointerDispatchOptions {}

export function createNativeDispatch(
	document: Document,
	options: NativeDispatchOptions = {},
): NativeEventDispatch {
	const dispatchPointer = createPointerDispatch(document, options);
	return (nativeEvent: NativeEvent): boolean => {
		if (!isKeyboardEvent(nativeEvent)) {
			return dispatchPointer(nativeEvent);
		}
		const target = document.activeElement;
		if (!target) {
			return true;
		}
		if (nativeEvent.type === 'keydown' && !MODIFIER_KEYS.has(nativeEvent.key)) {
			setInputModality(document, 'keyboard');
		}
		const event = new KeyboardEvent(nativeEvent.type, {
			...nativeEvent,
			keyCode: nativeKeyCode(nativeEvent),
			bubbles: true,
			cancelable: true,
			composed: true,
		});
		const performDefaultAction = dispatch(target, { event, isTrusted: true });

		if (!performDefaultAction) {
			// Releasing Space ends a keyboard press even when a listener cancels the keyup.
			if (event.type === 'keyup' && event.key === ' ') {
				setBeingActivated(document, { source: 'keyboard', element: null });
			}
			return false;
		}
		if (event.type === 'keydown' && event.key === 'Tab') {
			// Moving focus while the pointer is held ends its press.
			setBeingActivated(document, { source: 'pointer', element: null });
			moveFocus(document, event.shiftKey);
		} else if (!runKeyboardDefault(target, event) && event.type === 'keydown') {
			applyFocusedEdit(document, event);
		}
		return performDefaultAction;
	};
}

/** Sequential focus navigation, starting from either end of the focus order when nothing has focus. */
function moveFocus(document: Document, backward: boolean): void {
	const current = getActiveElement(document);
	const next = current
		? incrementFocus(current, backward ? -1 : 1)
		: getFocusOrder(document).at(backward ? -1 : 0);
	if (next) {
		transitionActiveElement(document, next);
	}
}

/** Keys that only modify others, which don't count as interacting with the keyboard. */
const MODIFIER_KEYS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta']);

export type NativeEvent = NativeKeyboardEvent | NativePointerEvent | NativeWheelEvent;

export interface NativeKeyboardEvent extends NativeEventModifiers {
	type: 'keydown' | 'keyup';
	key: string;
	code?: string;
	location?: number;
	repeat?: boolean;
}

/** A pointer report from the host, in viewport cells. */
export interface NativePointerEvent extends NativeEventModifiers {
	type: 'pointerdown' | 'pointerup' | 'pointermove';
	x: number;
	y: number;
	/** The button that changed: 0 primary, 1 auxiliary, 2 secondary. Ignored on a move. */
	button?: number;
}

export interface NativeWheelEvent extends NativeEventModifiers {
	type: 'wheel';
	x: number;
	y: number;
	deltaX?: number;
	deltaY?: number;
	/** A `WheelEvent` delta mode. Defaults to lines, which is what a terminal reports. */
	deltaMode?: number;
}

export type NativeEventModifiers = Pick<
	KeyboardEventInit,
	'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>;

function isKeyboardEvent(event: NativeEvent): event is NativeKeyboardEvent {
	return event.type === 'keydown' || event.type === 'keyup';
}

function nativeKeyCode(event: { key: string; code?: string }): number {
	if (/^[a-z]$/i.test(event.key)) {
		return event.key.toUpperCase().charCodeAt(0);
	}
	if (/^[0-9]$/.test(event.key)) {
		return event.key.charCodeAt(0);
	}
	if (event.code && /^Digit[0-9]$/.test(event.code)) {
		return event.code.charCodeAt(5);
	}
	return fixedKeyCodes.get(event.key) ?? 0;
}
const fixedKeyCodes = new Map<string, number>([
	['Backspace', 8],
	['Tab', 9],
	['Enter', 13],
	['Shift', 16],
	['Control', 17],
	['Alt', 18],
	['CapsLock', 20],
	['Escape', 27],
	[' ', 32],
	['PageUp', 33],
	['PageDown', 34],
	['End', 35],
	['Home', 36],
	['ArrowLeft', 37],
	['ArrowUp', 38],
	['ArrowRight', 39],
	['ArrowDown', 40],
	['Delete', 46],
]);
