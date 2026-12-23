import type { HTMLElement } from '../dom.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';

export interface Disablable extends HTMLElement {
	disabled: boolean;
}

export const Disablable = createMixin<Disablable, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base implements Disablable {
			get disabled(): boolean {
				return this.hasAttributeNS(null, 'disabled');
			}

			set disabled(value: boolean) {
				setBooleanAttribute(this, { name: 'disabled', value });
			}
		},
);
