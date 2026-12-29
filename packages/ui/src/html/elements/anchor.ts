import { Focusable, HTMLElement, KeyboardActivation } from '../../dom.ts';
import { mixin } from '../../dom/mixins/mixin.ts';
import { activation, type Activatable, type ActivationBehavior } from '../../events/activation.ts';
import { activationKeys, type ActivationKeys } from '../../events/keyboard-activation.ts';

const ENTER: ActivationKeys = { enter: true, space: false };
const NO_KEYS: ActivationKeys = { enter: false, space: false };

/** Following a link does nothing yet, but having activation behavior keeps a click on one its own. */
const FOLLOW: ActivationBehavior = { activate() {} };

export class HTMLAnchorElement
	extends mixin(HTMLElement, [Focusable, KeyboardActivation])
	implements Activatable
{
	/**
	 * A link with an `href` follows it when clicked. There is nowhere to navigate in a terminal, so
	 * apps handle the click, as client-side routers do.
	 * https://html.spec.whatwg.org/multipage/links.html#links-created-by-a-and-area-elements
	 */
	[activation](): ActivationBehavior | null {
		return this.hasAttributeNS(null, 'href') ? FOLLOW : null;
	}

	/** Enter follows a link; Space scrolls the page instead, as in browsers. */
	override [activationKeys](): ActivationKeys {
		return this.hasAttributeNS(null, 'href') ? ENTER : NO_KEYS;
	}
}
