import { text, type Op } from '@bomb.sh/tty';
import {
	HTMLInputElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLSelectElement,
	stripAndCollapseAsciiWhitespace,
	type Element,
} from './dom.ts';
import { parseTabIndex as parseInteger } from './parse-tab-index.ts';

/**
 * What a form control paints in place of its children. Like a browser's native widgets,
 * controls take their default size from attributes such as `size`, not from CSS.
 */
export interface ControlPaint {
	/** Default content width in cells. */
	width: number;
	/** Default content height in cells. */
	height: number;
	content: Op[];
}

/** The paint for a form control, or undefined to lay the element out from its children. */
export function paintControl(element: Element): ControlPaint | undefined {
	if (element instanceof HTMLInputElement && TEXT_FIELD_TYPES.has(element.type)) {
		return paintTextField(element);
	}
	if (element instanceof HTMLSelectElement && isDropDown(element)) {
		return paintDropDown(element);
	}
	return undefined;
}

/** Input types that paint as a single-line text field. */
const TEXT_FIELD_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'number', 'password']);

/** Clay's `CLAY_TEXT_WRAP_NONE`: a single-line field clips its value instead of wrapping it. */
const TEXT_WRAP_NONE = 2;

/** The default number of cells a text field shows, from the HTML `size` attribute. */
const DEFAULT_SIZE = 20;

function paintTextField(input: HTMLInputElement): ControlPaint {
	// https://html.spec.whatwg.org/multipage/input.html#attr-input-size
	const size = parseInteger(input.getAttributeNS(null, 'size'));
	const value = input.type === 'password' ? '•'.repeat([...input.value].length) : input.value;
	return {
		width: size !== null && size > 0 ? size : DEFAULT_SIZE,
		height: 1,
		content: value === '' ? [] : [text(value, { wrap: TEXT_WRAP_NONE })],
	};
}

/** Selects with `multiple` or a `size` over 1 are list boxes, which keep laying out their options. */
function isDropDown(select: HTMLSelectElement): boolean {
	if (select.hasAttributeNS(null, 'multiple')) {
		return false;
	}
	const size = parseInteger(select.getAttributeNS(null, 'size'));
	return size === null || size <= 1;
}

const ARROW = ' ▾';

/**
 * A drop-down shows its selected option and an arrow, and is as wide as its widest
 * option, as in browsers. It reads `selected` attributes until selects track selectedness
 * of their own: the last selected option wins, else the first option that isn't disabled.
 */
function paintDropDown(select: HTMLSelectElement): ControlPaint {
	const options = listOptions(select);
	const selected =
		options.findLast((option) => option.hasAttributeNS(null, 'selected')) ??
		options.find((option) => !option.hasAttributeNS(null, 'disabled'));
	const labels = options.map(optionLabel);
	const width = Math.max(0, ...labels.map((label) => [...label].length));
	const label = selected ? optionLabel(selected) : '';
	const padding = ' '.repeat(width - [...label].length);
	return {
		width: width + ARROW.length,
		height: 1,
		content: [text(`${label}${padding}${ARROW}`, { wrap: TEXT_WRAP_NONE })],
	};
}

/** https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list */
function listOptions(select: HTMLSelectElement): HTMLOptionElement[] {
	const options: HTMLOptionElement[] = [];
	for (const child of select.children) {
		if (child instanceof HTMLOptionElement) {
			options.push(child);
		} else if (child instanceof HTMLOptGroupElement) {
			for (const grandchild of child.children) {
				if (grandchild instanceof HTMLOptionElement) {
					options.push(grandchild);
				}
			}
		}
	}
	return options;
}

/** https://html.spec.whatwg.org/multipage/form-elements.html#concept-option-label */
function optionLabel(option: HTMLOptionElement): string {
	const label = option.getAttributeNS(null, 'label');
	return label || stripAndCollapseAsciiWhitespace(option.textContent ?? '');
}
