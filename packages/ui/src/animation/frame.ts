/* oxlint-disable bombshell-dev/exported-function-async -- most frames settle nothing and stay synchronous. */

import type { Document } from '../dom.ts';
import { takeAnimationEvents } from '../css/style-document.ts';
import { dispatch } from '../events/event-target.ts';
import { AnimationEvent, TransitionEvent } from './animation-event.ts';
import { advanceAnimations, takePlaybackEvents } from './web-animations.ts';

/**
 * A frame's "update animations and send events": moves `document`'s timeline to the frame's time, lets the
 * promises that settled run their callbacks, then fires the animation, transition and playback events waiting.
 * It runs before the frame's animation frame callbacks, as in browsers, so a callback reads the styles of the time
 * it is given. It returns a promise only when promises settled, for the microtask checkpoint between the two.
 * https://drafts.csswg.org/web-animations-1/#update-animations-and-send-events
 */
export function updateAnimationsAndSendEvents(
	document: Document,
	now: number,
): Promise<void> | undefined {
	const settled = advanceAnimations(document, now);
	if (settled === 0) {
		sendEvents(document);
		return undefined;
	}
	return new Promise<void>((resolve) => {
		// A task runs after every microtask, the promise callbacks' own included.
		setImmediate(() => {
			sendEvents(document);
			resolve();
		});
	});
}

/**
 * CSS's events come first: css gives them no scheduled time to sort them among the playback events by.
 */
function sendEvents(document: Document): void {
	const css = takeAnimationEvents(document);
	const playback = takePlaybackEvents(document);
	for (const { element, record } of css) {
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
	playback();
}
