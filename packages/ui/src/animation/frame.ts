/* oxlint-disable bombshell-dev/exported-function-async -- a frame's animation update is synchronous. */

import type { Document } from '../dom.ts';
import { styleDocumentOf, takeAnimationEvents } from '../css/style-document.ts';
import { dispatch } from '../events/event-target.ts';
import { AnimationEvent, TransitionEvent } from './animation-event.ts';

/**
 * A frame's "update animations and send events": moves `document`'s animations and transitions to the frame's time,
 * then fires the events they and the last frame's style changes produced. It runs before the frame's animation frame
 * callbacks, as in browsers, so a callback reads the styles of the time it is given.
 * https://html.spec.whatwg.org/multipage/webappapis.html#update-the-rendering
 * https://drafts.csswg.org/web-animations-1/#update-animations-and-send-events
 */
export function updateAnimationsAndSendEvents(document: Document, now: number): void {
	styleDocumentOf(document).setTime(now);
	for (const { element, record } of takeAnimationEvents(document)) {
		const init = {
			bubbles: true,
			elapsedTime: record.elapsedTime,
			pseudoElement: record.pseudoElement ?? '',
		};
		const event =
			'animationName' in record
				? new AnimationEvent(record.type, { ...init, animationName: record.animationName })
				: new TransitionEvent(record.type, { ...init, propertyName: record.propertyName });
		dispatch(element, { event, isTrusted: true });
	}
}
