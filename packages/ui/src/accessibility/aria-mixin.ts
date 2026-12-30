import type { Element, Node } from '../dom.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';

/** The ARIA attributes that reflect as strings, by property name. Those that reflect elements come later. */
const reflected = {
	role: 'role',
	ariaAtomic: 'aria-atomic',
	ariaAutoComplete: 'aria-autocomplete',
	ariaBrailleLabel: 'aria-braillelabel',
	ariaBrailleRoleDescription: 'aria-brailleroledescription',
	ariaBusy: 'aria-busy',
	ariaChecked: 'aria-checked',
	ariaColCount: 'aria-colcount',
	ariaColIndex: 'aria-colindex',
	ariaColIndexText: 'aria-colindextext',
	ariaColSpan: 'aria-colspan',
	ariaCurrent: 'aria-current',
	ariaDescription: 'aria-description',
	ariaDisabled: 'aria-disabled',
	ariaExpanded: 'aria-expanded',
	ariaHasPopup: 'aria-haspopup',
	ariaHidden: 'aria-hidden',
	ariaInvalid: 'aria-invalid',
	ariaKeyShortcuts: 'aria-keyshortcuts',
	ariaLabel: 'aria-label',
	ariaLevel: 'aria-level',
	ariaLive: 'aria-live',
	ariaModal: 'aria-modal',
	ariaMultiLine: 'aria-multiline',
	ariaMultiSelectable: 'aria-multiselectable',
	ariaOrientation: 'aria-orientation',
	ariaPlaceholder: 'aria-placeholder',
	ariaPosInSet: 'aria-posinset',
	ariaPressed: 'aria-pressed',
	ariaReadOnly: 'aria-readonly',
	ariaRelevant: 'aria-relevant',
	ariaRequired: 'aria-required',
	ariaRoleDescription: 'aria-roledescription',
	ariaRowCount: 'aria-rowcount',
	ariaRowIndex: 'aria-rowindex',
	ariaRowIndexText: 'aria-rowindextext',
	ariaRowSpan: 'aria-rowspan',
	ariaSelected: 'aria-selected',
	ariaSetSize: 'aria-setsize',
	ariaSort: 'aria-sort',
	ariaValueMax: 'aria-valuemax',
	ariaValueMin: 'aria-valuemin',
	ariaValueNow: 'aria-valuenow',
	ariaValueText: 'aria-valuetext',
} as const;

export type ARIAMixin = Node & { -readonly [Property in keyof typeof reflected]: string | null };

/**
 * `role` and the `aria-*` attributes as nullable string properties: null when the attribute is
 * missing, and setting null or undefined removes it.
 * https://w3c.github.io/aria/#ARIAMixin
 */
export const ARIAMixin = createMixin<ARIAMixin, Constructor<Node>>((Base) => {
	abstract class Mixed extends Base {}
	for (const [property, name] of Object.entries(reflected)) {
		Object.defineProperty(Mixed.prototype, property, {
			configurable: true,
			enumerable: true,
			get(this: Element): string | null {
				return this.getAttributeNS(null, name);
			},
			set(this: Element, value: string | null | undefined): void {
				// A nullable DOMString takes undefined as null.
				if (value === null || value === undefined) {
					this.removeAttributeNS(null, name);
				} else {
					this.setAttributeNS(null, name, `${value}`);
				}
			},
		});
	}
	return Mixed as unknown as Constructor<ARIAMixin>;
});
