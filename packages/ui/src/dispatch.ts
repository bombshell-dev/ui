/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import {
	dispatchEvent,
	KeyboardEvent,
	nativeKeyCode,
	type Document,
	type KeyboardEventInit,
} from './dom.ts';

export interface NativeEventDispatch {
	(event: NativeEvent): void;
}

export function createNativeDispatch(document: Document): NativeEventDispatch {
	return (event: NativeEvent): void => {
		if (document.activeElement) {
			dispatchEvent(document.activeElement, {
				event: new KeyboardEvent(event.type, {
					...event,
					keyCode: nativeKeyCode(event),
					bubbles: true,
					cancelable: true,
					composed: true,
				}),
				isTrusted: true,
			});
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
