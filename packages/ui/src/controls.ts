import { text, type Op } from '@bomb.sh/tty';
import { HTMLInputElement, HTMLTextAreaElement, type Element } from './dom.ts';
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
	if (element instanceof HTMLInputElement && TEXT_FIELD_TYPES.has(element.type)) {
		return paintTextField(element);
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
		content: value !== '' ? [text(value, { wrap: TEXT_WRAP_NONE })] : placeholderText(input),
	};
}

/**
 * A text area paints its text in a box `cols` cells wide and `rows` tall (20 by 2 by
 * default), wrapping at words, with a resize handle in the bottom-right corner.
 */
function paintTextArea(textarea: HTMLTextAreaElement): ControlPaint {
	// https://html.spec.whatwg.org/multipage/form-elements.html#attr-textarea-cols
	const cols = parseInteger(textarea.getAttributeNS(null, 'cols'));
	const rows = parseInteger(textarea.getAttributeNS(null, 'rows'));
	const { value } = textarea;
	return {
		width: cols !== null && cols > 0 ? cols : 20,
		height: rows !== null && rows > 0 ? rows : 2,
		content: value !== '' ? [text(value)] : placeholderText(textarea),
		wraps: true,
		corner: '◢',
	};
}

/** tty's dim text attribute, `ATTR_DIM` in its cell.h. tty doesn't export its attribute bits. */
const TEXT_DIM = 0x02;

/**
 * The dimmed placeholder an empty text control shows. A text field strips line breaks from
 * it and clips it to one row; a text area wraps it and keeps its line breaks.
 * https://html.spec.whatwg.org/multipage/input.html#attr-input-placeholder
 */
function placeholderText(control: HTMLInputElement | HTMLTextAreaElement): Op[] {
	const hint = control.getAttributeNS(null, 'placeholder') ?? '';
	if (control instanceof HTMLInputElement) {
		const line = hint.replace(/[\r\n]/g, '');
		return line === '' ? [] : [text(line, { wrap: TEXT_WRAP_NONE, attrs: TEXT_DIM })];
	}
	return hint === '' ? [] : [text(hint.replace(/\r\n?/g, '\n'), { attrs: TEXT_DIM })];
}
