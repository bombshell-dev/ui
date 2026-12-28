import { HTMLDetailsElement, HTMLElement, KeyboardActivation } from '../../dom.ts';
import { mixin } from '../../dom/mixins/mixin.ts';
import { activation, type Activatable, type ActivationBehavior } from '../../events/activation.ts';
import { activationKeys, type ActivationKeys } from '../../events/keyboard-activation.ts';
import { isMainSummary } from '../../focus/focusable.ts';
import { parseTabIndex } from '../../focus/parse-tab-index.ts';

const NO_KEYS: ActivationKeys = { enter: false, space: false };
const BOTH: ActivationKeys = { enter: true, space: true };

export class HTMLSummaryElement
	extends mixin(HTMLElement, [KeyboardActivation])
	implements Activatable
{
	override get tabIndex(): number {
		return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? (isMainSummary(this) ? 0 : -1);
	}

	override set tabIndex(value: number) {
		super.tabIndex = value;
	}

	/**
	 * Clicking the first summary of a `<details>` opens or closes it.
	 * https://html.spec.whatwg.org/multipage/interactive-elements.html#the-summary-element
	 */
	[activation](): ActivationBehavior | null {
		if (!isMainSummary(this)) {
			return null;
		}
		return {
			activate: () => {
				const details = this.parentElement;
				if (details instanceof HTMLDetailsElement) {
					details.open = !details.open;
				}
			},
		};
	}

	override [activationKeys](): ActivationKeys {
		return isMainSummary(this) ? BOTH : NO_KEYS;
	}
}
