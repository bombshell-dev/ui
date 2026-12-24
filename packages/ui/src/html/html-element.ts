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

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types its on* accessors.
export class HTMLElement extends Element {
	#dataset = new DOMStringMap(this);

	get dataset(): DOMStringMap {
		return this.#dataset;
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

// Each on* property is an accessor on the prototype; these interfaces type them.
export interface HTMLElement extends GlobalEventHandlers {}

defineEventHandlers(HTMLElement.prototype, globalEventHandlers);
