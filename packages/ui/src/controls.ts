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
import { hasUserAgentState } from './element-state.ts';
import { parseTabIndex as parseInteger } from './parse-tab-index.ts';

type TextOptions = NonNullable<Parameters<typeof text>[1]>;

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
	/** Whether the content is the control's text, which the control's own `text-decoration` underlines. */
	decorated?: boolean;
}

/** What a control inherits from layout for painting. */
export interface PaintContext {
	/** The TTY color of the element's inherited `accent-color`. */
	accent: string;
	/** Whether a rule sets the element's own `color`, which then wins over the accent. */
	colored: boolean;
	/**
	 * The placeholder's color: the control's text color mixed toward the background. Absent when
	 * that color can't be mixed, such as a terminal palette color, and the placeholder takes the
	 * palette's gray instead.
	 */
	placeholder?: string;
}

/** The paint for a form control, or undefined to lay the element out from its children. */
export function paintControl(
	element: Element,
	{ accent, colored, placeholder }: PaintContext,
): ControlPaint | undefined {
	if (element instanceof HTMLInputElement) {
		if (TEXT_FIELD_TYPES.has(element.type)) {
			return paintTextField(element, placeholder);
		}
		if (element.type === 'checkbox') {
			return paintMark(element, { marks: CHECKBOX_MARKS, accent: colored ? undefined : accent });
		}
		if (element.type === 'radio') {
			return paintMark(element, { marks: RADIO_MARKS, accent: colored ? undefined : accent });
		}
	}
	if (element instanceof HTMLSelectElement && isDropDown(element)) {
		return paintDropDown(element);
	}
	if (element instanceof HTMLTextAreaElement) {
		return paintTextArea(element, placeholder);
	}
	return undefined;
}

/** Input types that paint as a single-line text field. */
const TEXT_FIELD_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'number', 'password']);

/** Clay's `CLAY_TEXT_WRAP_NONE`: a single-line field clips its value instead of wrapping it. */
const TEXT_WRAP_NONE = 2;

/** The default number of cells a text field shows, from the HTML `size` attribute. */
const DEFAULT_SIZE = 20;

function paintTextField(input: HTMLInputElement, placeholder: string | undefined): ControlPaint {
	// https://html.spec.whatwg.org/multipage/input.html#attr-input-size
	const size = parseInteger(input.getAttributeNS(null, 'size'));
	const value = input.type === 'password' ? '•'.repeat([...input.value].length) : input.value;
	const caret = hasUserAgentState(input, 'focus') ? caretOffset(input) : undefined;
	let content: Op[];
	if (value !== '') {
		content = [text(value, { wrap: TEXT_WRAP_NONE, ...(caret === undefined ? {} : { caret }) })];
	} else {
		content = placeholderText(input, placeholder);
		if (caret !== undefined) {
			// The caret sits before the placeholder, or alone in an empty field.
			content =
				content.length > 0 ? content.map((op) => ({ ...op, caret: 0 })) : [text('', { caret: 0 })];
		}
	}
	return {
		width: size !== null && size > 0 ? size : DEFAULT_SIZE,
		height: 1,
		content,
		decorated: true,
	};
}

/**
 * Where a focused field's caret sits, in code points as tty counts them: at the focus end of
 * the selection, which is its start when the selection runs backward.
 */
function caretOffset(input: HTMLInputElement): number {
	const offset =
		input.selectionDirection === 'backward' ? input.selectionStart! : input.selectionEnd!;
	let codePoints = 0;
	for (const _ of input.value.slice(0, offset)) {
		codePoints++;
	}
	return codePoints;
}

/**
 * A text area paints its text in a box `cols` cells wide and `rows` tall (20 by 2 by
 * default), wrapping at words, with a resize handle in the bottom-right corner.
 */
function paintTextArea(
	textarea: HTMLTextAreaElement,
	placeholder: string | undefined,
): ControlPaint {
	// https://html.spec.whatwg.org/multipage/form-elements.html#attr-textarea-cols
	const cols = parseInteger(textarea.getAttributeNS(null, 'cols'));
	const rows = parseInteger(textarea.getAttributeNS(null, 'rows'));
	const { value } = textarea;
	return {
		width: cols !== null && cols > 0 ? cols : 20,
		height: rows !== null && rows > 0 ? rows : 2,
		content: value !== '' ? [text(value)] : placeholderText(textarea, placeholder),
		wraps: true,
		corner: '◢',
		decorated: true,
	};
}

/**
 * The placeholder's color when the control's own can't be mixed. It is a color rather than
 * the terminal's dim attribute, which would dim the field's underline beneath the text too.
 */
const PLACEHOLDER_FALLBACK = '-ansi-bright-black';

/**
 * The subtle placeholder an empty text control shows: in `color` when given, which is the
 * control's color at reduced opacity, and in the palette's gray otherwise. A text field strips line breaks
 * from it and clips it to one row; a text area wraps it and keeps its line breaks.
 * https://html.spec.whatwg.org/multipage/input.html#attr-input-placeholder
 */
function placeholderText(
	control: HTMLInputElement | HTMLTextAreaElement,
	color: string | undefined,
): Op[] {
	const hint = control.getAttributeNS(null, 'placeholder') ?? '';
	const subtle: TextOptions = { color: color ?? PLACEHOLDER_FALLBACK };
	if (control instanceof HTMLInputElement) {
		const line = hint.replace(/[\r\n]/g, '');
		return line === '' ? [] : [text(line, { wrap: TEXT_WRAP_NONE, ...subtle })];
	}
	return hint === '' ? [] : [text(hint.replace(/\r\n?/g, '\n'), subtle)];
}

/** The marks an input shows when unchecked and checked. */
type Marks = readonly [unchecked: string, checked: string];

const CHECKBOX_MARKS: Marks = ['□', '■'];

const RADIO_MARKS: Marks = ['○', '●'];

/**
 * A one-cell mark that shows whether the input is checked, in its accent color when it is.
 * It reads the `checked` attribute, as `:checked` does, until inputs track checkedness of
 * their own.
 */
function paintMark(
	input: HTMLInputElement,
	{ marks: [unchecked, checked], accent }: { marks: Marks; accent: string | undefined },
): ControlPaint {
	const content = input.hasAttributeNS(null, 'checked')
		? text(checked, accent === undefined ? {} : { color: accent })
		: text(unchecked);
	return { width: 1, height: 1, content: [content] };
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
