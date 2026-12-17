/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	getActiveElement,
	getFocusOrder,
	incrementFocus,
	editText,
	moveCaret,
	KeyboardEvent,
	transitionActiveElement,
	type Document,
	type KeyboardEventInit,
} from './dom.ts';
import { dispatch } from './events.ts';

/** Dispatches a native event; returns false when a listener canceled its default action. */
export interface NativeEventDispatch {
	(event: NativeEvent): boolean;
}

export function createNativeDispatch(document: Document): NativeEventDispatch {
	return (nativeEvent: NativeEvent): boolean => {
		const target = document.activeElement;
		if (!target) {
			return true;
		}
		const event = new KeyboardEvent(nativeEvent.type, {
			...nativeEvent,
			keyCode: nativeKeyCode(nativeEvent),
			bubbles: true,
			cancelable: true,
			composed: true,
		});
		const performDefaultAction = dispatch(target, { event, isTrusted: true });

		if (performDefaultAction && event.type === 'keydown' && event.key === 'Tab') {
			const current = getActiveElement(document);
			const next = current
				? incrementFocus(current, event.shiftKey ? -1 : 1)
				: getFocusOrder(document).at(event.shiftKey ? -1 : 0);

			if (next) {
				transitionActiveElement(document, next);
			}
		} else if (performDefaultAction && event.type === 'keydown') {
			switch (event.key) {
				case 'ArrowLeft':
				case 'ArrowRight':
				case 'ArrowUp':
				case 'ArrowDown':
					moveCaret(document, event);
					break;
				default:
					editText(document, event);
			}
		}
		return performDefaultAction;
	};
}

export type NativeEvent = NativeKeyboardEvent;

export interface NativeKeyboardEvent extends NativeEventModifiers {
	type: 'keydown' | 'keyup';
	key: string;
	code?: string;
	location?: number;
	repeat?: boolean;
}

export type NativeEventModifiers = Pick<
	KeyboardEventInit,
	'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>;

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
