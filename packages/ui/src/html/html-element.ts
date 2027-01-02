import { DOMStringMap } from '../dom/attributes/dom-string-map.ts';
import { Element } from '../dom.ts';
import {
	defineEventHandlers,
	globalEventHandlers,
	type GlobalEventHandlers,
} from '../events/event-handlers.ts';
import { transitionActiveElement } from '../focus/active-element.ts';
import { isFocusable } from '../focus/focusable.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';
import { parseTabIndex } from '../focus/parse-tab-index.ts';
import { isActuallyDisabled } from '../forms/disabled.ts';
import { fireSyntheticClick } from '../events/synthetic-click.ts';

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class HTMLElement extends Element {
	#dataset = new DOMStringMap(this);

	get dataset(): DOMStringMap {
		return this.#dataset;
	}

	/** The element's advisory information, such as a tooltip would show. On `style`, its style sheet set. */
	get title(): string {
		return this.getAttributeNS(null, 'title') ?? '';
	}

	set title(value: string) {
		this.setAttributeNS(null, 'title', `${value}`);
	}

	get tabIndex(): number {
		return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? -1;
	}

	set tabIndex(value: number) {
		this.setAttributeNS(null, 'tabindex', String(value | 0));
	}

	get inert(): boolean {
		return this.hasAttributeNS(null, 'inert');
	}

	set inert(value: boolean) {
		setBooleanAttribute(this, { name: 'inert', value });
	}

	/**
	 * Fires an untrusted `click` here, which runs activation behavior as a real click would, unless
	 * this is a disabled form control or a `click()` here hasn't returned yet.
	 * https://html.spec.whatwg.org/multipage/interaction.html#dom-click
	 */
	click(): void {
		// A disabled fieldset is a disabled form control too.
		const disabledFieldset = this.localName === 'fieldset' && this.hasAttributeNS(null, 'disabled');
		if (isActuallyDisabled(this) || disabledFieldset || clicksInProgress.has(this)) {
			return;
		}
		clicksInProgress.add(this);
		try {
			fireSyntheticClick(this, { isTrusted: false });
		} finally {
			clicksInProgress.delete(this);
		}
	}

	focus(): void {
		if (isFocusable(this)) {
			transitionActiveElement(this.ownerDocument, this);
		}
	}

	blur(): void {
		if (!this.isConnected) {
			return;
		} else if (this === this.ownerDocument.activeElement) {
			transitionActiveElement(this.ownerDocument, null);
		}
	}
}

/** Elements whose `click()` is running, so that one can't click itself again. */
const clicksInProgress = new WeakSet<HTMLElement>();

// Each on* property is an accessor on the prototype; these interfaces type them.
export interface HTMLElement extends GlobalEventHandlers {}

defineEventHandlers(HTMLElement.prototype, globalEventHandlers);
