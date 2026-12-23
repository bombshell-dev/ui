import type { HTMLElement } from '../dom.ts';
import { type Constructor, createMixin } from '../dom/mixins/mixin.ts';
import { parseTabIndex } from './parse-tab-index.ts';

export interface Focusable extends HTMLElement {}

export const Focusable = createMixin<Focusable, Constructor<HTMLElement>>(
	(Base) =>
		class extends Base {
			override get tabIndex(): number {
				return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? 0;
			}

			override set tabIndex(value: number) {
				super.tabIndex = value;
			}
		},
);
