import { text, type Op } from '@bomb.sh/tty';
import {
	HTMLInputElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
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
	/** Whether the content wraps at the box's width, so only what overflows downward clips. */
	wraps?: boolean;
	/** A glyph pinned to the box's bottom-right corner. */
	corner?: string;
}

/** The paint for a form control, or undefined to lay the element out from its children. */
export function paintControl(element: Element): ControlPaint | undefined {
	if (element instanceof HTMLInputElement) {
		if (TEXT_FIELD_TYPES.has(element.type)) {
			return paintTextField(element);
		}
		if (element.type === 'checkbox') {
			return paintMark(element, CHECKBOX_MARKS);
		}
		if (element.type === 'radio') {
			return paintMark(element, RADIO_MARKS);
		}
	}
	if (element instanceof HTMLSelectElement && isDropDown(element)) {
		return paintDropDown(element);
	}
	if (element instanceof HTMLTextAreaElement) {
		return paintTextArea(element);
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

/**
 * A text area paints its text in a box `cols` cells wide and `rows` tall (20 by 2 by
 * default), wrapping at words, with a resize handle in the bottom-right corner. It
 * reads its text content until text areas track a value of their own.
 */
function paintTextArea(textarea: HTMLTextAreaElement): ControlPaint {
	// https://html.spec.whatwg.org/multipage/form-elements.html#attr-textarea-cols
	const cols = parseInteger(textarea.getAttributeNS(null, 'cols'));
	const rows = parseInteger(textarea.getAttributeNS(null, 'rows'));
	const value = textarea.textContent ?? '';
	return {
		width: cols !== null && cols > 0 ? cols : 20,
		height: rows !== null && rows > 0 ? rows : 2,
		content: value === '' ? [] : [text(value)],
		wraps: true,
		corner: '◢',
	};
}

/** The marks an input shows when unchecked and checked. */
type Marks = readonly [unchecked: string, checked: string];

const CHECKBOX_MARKS: Marks = ['□', '■'];

const RADIO_MARKS: Marks = ['○', '●'];

/**
 * A one-cell mark that shows whether the input is checked. It reads the `checked`
 * attribute, as `:checked` does, until inputs track checkedness of their own.
 */
function paintMark(input: HTMLInputElement, [unchecked, checked]: Marks): ControlPaint {
	const mark = input.hasAttributeNS(null, 'checked') ? checked : unchecked;
	return { width: 1, height: 1, content: [text(mark)] };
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
