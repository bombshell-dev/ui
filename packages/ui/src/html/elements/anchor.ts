import { Focusable, HTMLElement } from '../../dom.ts';
import { mixin } from '../../dom/mixins/mixin.ts';
import { activation, type Activatable, type ActivationBehavior } from '../../events/activation.ts';

/** Following a link does nothing yet, but having activation behavior keeps a click on one its own. */
const FOLLOW: ActivationBehavior = { activate() {} };

export class HTMLAnchorElement extends mixin(HTMLElement, [Focusable]) implements Activatable {
	/**
	 * A link with an `href` follows it when clicked. There is nowhere to navigate in a terminal, so
	 * apps handle the click, as client-side routers do.
	 * https://html.spec.whatwg.org/multipage/links.html#links-created-by-a-and-area-elements
	 */
	[activation](): ActivationBehavior | null {
		return this.hasAttributeNS(null, 'href') ? FOLLOW : null;
	}
}
