import { HTMLElement } from '../../dom.ts';
import { isMainSummary } from '../../focus/focusable.ts';
import { parseTabIndex } from '../../focus/parse-tab-index.ts';

export class HTMLSummaryElement extends HTMLElement {
	override get tabIndex(): number {
		return parseTabIndex(this.getAttributeNS(null, 'tabindex')) ?? (isMainSummary(this) ? 0 : -1);
	}

	override set tabIndex(value: number) {
		super.tabIndex = value;
	}
}
