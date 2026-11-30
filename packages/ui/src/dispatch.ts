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

export interface NativeEventDispatch {
	(event: NativeEvent): void;
}

export function createNativeDispatch(document: Document): NativeEventDispatch {
	return (event: NativeEvent): void => {
		if (document.activeElement) {
			const performDefaultAction = dispatchEvent(document.activeElement, {
				event: new KeyboardEvent(event.type, {
					...event,
					keyCode: nativeKeyCode(event),
					bubbles: true,
					cancelable: true,
					composed: true,
				}),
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
