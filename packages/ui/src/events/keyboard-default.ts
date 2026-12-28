import type { KeyboardEvent } from '../dom.ts';

/**
 * What an element does by default with a key that reaches it, such as a button clicking on Enter. The
 * focused element is the target of every key, so only it is asked, after the event's listeners and
 * only when none canceled it.
 */
export const keyboardDefault: unique symbol = Symbol('keyboard default');

export interface KeyboardDefault {
	/** Returns true when it handled the key, so that nothing else, such as editing, does. */
	[keyboardDefault](event: KeyboardEvent): boolean;
}

/** Run the default action `target` has for `event`. Returns true when it handled the key. */
export function runKeyboardDefault(target: EventTarget, event: KeyboardEvent): boolean {
	const handler = target as Partial<KeyboardDefault>;
	return typeof handler[keyboardDefault] === 'function' && handler[keyboardDefault](event);
}
