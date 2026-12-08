/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	dispatchEvent,
	getActiveElement,
	getFocusOrder,
	incrementFocus,
	KeyboardEvent,
	nativeKeyCode,
	transitionActiveElement,
	type Document,
	type KeyboardEventInit,
} from './dom.ts';
import { editFocusedInput } from './input/edit.ts';

export interface NativeEventDispatch {
	(event: NativeEvent): void;
}

export function createNativeDispatch(document: Document): NativeEventDispatch {
	return (nativeEvent: NativeEvent): void => {
		if (document.activeElement) {
			const event = new KeyboardEvent(nativeEvent.type, {
				...nativeEvent,
				keyCode: nativeKeyCode(nativeEvent),
				bubbles: true,
				cancelable: true,
				composed: true,
			});
			const performDefaultAction = dispatchEvent(document.activeElement, {
				event,
				isTrusted: true,
			});

			if (performDefaultAction && event.type === 'keydown' && event.key === 'Tab') {
				const current = getActiveElement(document);
				const next = current
					? incrementFocus(current, event.shiftKey ? -1 : 1)
					: getFocusOrder(document).at(event.shiftKey ? -1 : 0);

				if (next) {
					transitionActiveElement(document, next);
				}
			} else if (performDefaultAction && event.type === 'keydown') {
				editFocusedInput(document, event);
			}
		}
	};
}

export type NativeEvent = NativeKeyboardEvent;

export interface NativeKeyboardEvent extends NativeEventModifiers {
	type: 'keydown' | 'keyup';
	key: string;
	code?: string;
	location?: number;
	repeat?: boolean;
	isComposing?: boolean;
}

export type NativeEventModifiers = Pick<
	KeyboardEventInit,
	'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>;
