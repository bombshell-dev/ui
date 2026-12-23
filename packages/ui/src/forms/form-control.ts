import type { HTMLElement, HTMLFormElement } from '../dom.ts';
import { getBuiltInInternals } from './element-internals.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';

export interface FormControl extends HTMLElement {
	readonly form: HTMLFormElement | null;
	name: string;
}

/** The elements that have a form owner of their own and are submitted by name. */
export const FormControl = createMixin<FormControl, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base implements FormControl {
			get form(): HTMLFormElement | null {
				return getBuiltInInternals(this).form;
			}

			get name(): string {
				return this.getAttributeNS(null, 'name') ?? '';
			}

			set name(value: string) {
				this.setAttributeNS(null, 'name', `${value}`);
			}
		},
);
