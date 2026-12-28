import type { HTMLElement, KeyboardEvent } from '../dom.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';
import { keyboardDefault, type KeyboardDefault } from './keyboard-default.ts';
import { fireSyntheticClick } from './synthetic-click.ts';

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
				if (event.ctrlKey || event.altKey || event.metaKey) {
					spacePressed.delete(this);
					return false;
				}
				const keys = this[activationKeys]();
				if (event.key === 'Enter' && event.type === 'keydown' && keys.enter) {
					click(this, event);
					return true;
				}
				if (event.key === ' ' && keys.space) {
					if (event.type === 'keydown') {
						spacePressed.add(this);
					} else if (spacePressed.delete(this)) {
						click(this, event);
					}
					return true;
				}
				// Any other key cancels a press of Space.
				if (event.type === 'keydown') {
					spacePressed.delete(this);
				}
				return false;
			}
		},
);

/** Elements whose Space keydown was not canceled, waiting for its keyup. */
const spacePressed = new WeakSet<HTMLElement>();

function click(element: HTMLElement, event: KeyboardEvent): void {
	const { altKey, ctrlKey, metaKey, shiftKey } = event;
	fireSyntheticClick(element, {
		isTrusted: event.isTrusted,
		modifiers: { altKey, ctrlKey, metaKey, shiftKey },
	});
}
