import type { HTMLElement, KeyboardEvent } from '../dom.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';
import { beingActivated, setBeingActivated } from './active-state.ts';
import { getActiveElement } from '../focus/active-element.ts';
import { keyboardDefault, type KeyboardDefault } from './keyboard-default.ts';
import { fireSyntheticClick } from './synthetic-click.ts';
import { isActuallyDisabled } from '../forms/disabled.ts';

/** Which keys click an element. */
export interface ActivationKeys {
	/** Enter clicks on its keydown, and again on each repeat. */
	enter: boolean;
	/** Space clicks on its keyup, if its keydown reached the same element and nothing canceled either. */
	space: boolean;
}

/** The key under which an element says which keys click it right now. */
export const activationKeys: unique symbol = Symbol('activation keys');

export interface KeyboardActivation extends HTMLElement, KeyboardDefault {
	[activationKeys](): ActivationKeys;
}

const BOTH: ActivationKeys = { enter: true, space: true };

/**
 * Elements that a key clicks, as browsers do for buttons, checkboxes, links and summaries. The click is
 * a synthetic one, so it runs the element's activation behavior and is trusted when the key was.
 * Elements override `[activationKeys]()` when it depends on their state, such as an input's type.
 */
export const KeyboardActivation = createMixin<KeyboardActivation, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base implements KeyboardActivation {
			[activationKeys](): ActivationKeys {
				return BOTH;
			}

			[keyboardDefault](event: KeyboardEvent): boolean {
				const { ownerDocument: document } = this;
				const pressing = beingActivated(document, 'keyboard') === this;
				// A control disabled while it had focus, such as by a keydown listener, takes no keys.
				if (event.ctrlKey || event.altKey || event.metaKey || isActuallyDisabled(this)) {
					if (pressing) {
						setBeingActivated(document, { source: 'keyboard', element: null });
					}
					return false;
				}
				const keys = this[activationKeys]();
				if (event.key === 'Enter' && event.type === 'keydown' && keys.enter) {
					click(this, event);
					return true;
				}
				if (event.key === ' ' && keys.space) {
					if (event.type === 'keydown') {
						// Space holds the element :active until it is released, unless a keydown listener
						// moved focus away from it.
						if (getActiveElement(document) === this) {
							setBeingActivated(document, { source: 'keyboard', element: this });
						}
					} else if (pressing) {
						setBeingActivated(document, { source: 'keyboard', element: null });
						click(this, event);
					}
					return true;
				}
				// Any other key cancels a press of Space.
				if (event.type === 'keydown' && pressing) {
					setBeingActivated(document, { source: 'keyboard', element: null });
				}
				return false;
			}
		},
);

function click(element: HTMLElement, event: KeyboardEvent): void {
	const { altKey, ctrlKey, metaKey, shiftKey } = event;
	fireSyntheticClick(element, {
		isTrusted: event.isTrusted,
		modifiers: { altKey, ctrlKey, metaKey, shiftKey },
	});
}
