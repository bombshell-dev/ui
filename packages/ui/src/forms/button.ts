import { Disablable, Focusable, FormControl, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLButtonElement extends mixin(HTMLElement, [Disablable, Focusable, FormControl]) {
	get value(): string {
		return this.getAttributeNS(null, 'value') ?? '';
	}

	set value(value: string) {
		this.setAttributeNS(null, 'value', `${value}`);
	}
}
