import { text, type Op } from '@bomb.sh/tty';
import { HTMLInputElement, type Element } from '../dom.ts';
import { parseTabIndex as parseInteger } from '../focus/parse-tab-index.ts';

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

/** What a control inherits from layout for painting. */
export interface PaintContext {
	/** The TTY color of the element's inherited `accent-color`. */
	accent: string;
}

/** The paint for a form control, or undefined to lay the element out from its children. */
export function paintControl(element: Element, { accent }: PaintContext): ControlPaint | undefined {
	if (element instanceof HTMLInputElement) {
		if (TEXT_FIELD_TYPES.has(element.type)) {
			return paintTextField(element);
		}
		if (element.type === 'checkbox') {
			return paintMark(element, { marks: CHECKBOX_MARKS, accent });
		}
		if (element.type === 'radio') {
			return paintMark(element, { marks: RADIO_MARKS, accent });
		}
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

/** The marks an input shows when unchecked and checked. */
type Marks = readonly [unchecked: string, checked: string];

const CHECKBOX_MARKS: Marks = ['□', '■'];
const RADIO_MARKS: Marks = ['○', '●'];

/**
 * A one-cell mark that shows whether the input is checked, in its accent color when it is.
 */
function paintMark(
	input: HTMLInputElement,
	{ marks: [unchecked, checked], accent }: { marks: Marks; accent: string },
): ControlPaint {
	const content = input.checked ? text(checked, { color: accent }) : text(unchecked);
	return { width: 1, height: 1, content: [content] };
}
