/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */

import type { Element } from '../dom.ts';
import { dispatch } from './event-target.ts';
import { PointerEvent } from './ui-events.ts';

/**
 * Fire a `click` that no pointing device made, such as from `click()` or a key, which runs the
 * target's activation behavior. It has no pointer, so its `pointerId` is -1 and its `pointerType` is
 * empty, and `detail` is 0.
 * https://html.spec.whatwg.org/multipage/webappapis.html#fire-a-synthetic-pointer-event
 */
export function fireSyntheticClick(
	target: Element,
	{ isTrusted, modifiers = {} }: { isTrusted: boolean; modifiers?: SyntheticClickModifiers },
): boolean {
	const event = new PointerEvent('click', {
		bubbles: true,
		cancelable: true,
		composed: true,
		view: target.ownerDocument.defaultView ?? null,
		pointerId: -1,
		pointerType: '',
		...modifiers,
	});
	return dispatch(target, { event, isTrusted });
}

export interface SyntheticClickModifiers {
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
}
