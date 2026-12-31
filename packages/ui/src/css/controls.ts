import { close, fixed, grow, open, percent, text, type Op, type SizingAxis } from '@bomb.sh/tty';
import {
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
	type Element,
	type HTMLOptionElement,
} from '../dom.ts';
import { stripAndCollapseAsciiWhitespace } from '../dom/ascii.ts';
import { hasUserAgentState } from '../dom/element-state.ts';
import { listOfOptions } from '../forms/selectedness.ts';
import { parseTabIndex as parseInteger } from '../focus/parse-tab-index.ts';

type TextOptions = NonNullable<Parameters<typeof text>[1]>;

/** The text decoration a control's own style gives it. */
export type ControlDecoration = Readonly<
	Pick<TextOptions, 'underline' | 'underlineColor' | 'attrs'>
>;

/**
 * What a form control paints in place of its children. Like a browser's native widgets,
 * controls take their default size from attributes such as `size`, not from CSS, and CSS
 * `width` and `height` override it.
 */
export interface ControlPaint {
	/**
	 * Default content width in cells, or undefined for as wide as the content, which tty
	 * measures, so wide characters count as the cells they take.
	 */
	width?: number;
	/**
	 * The fewest cells a content width that tty measures may shrink to, so a crowded row can't squeeze the
	 * control away. Only read without a `width`.
	 */
	minWidth?: number;
	/** Default content height in cells. */
	height: number;
	/** The ops drawn inside the control's box. */
	ops: Op[];
}

/** What a control takes from layout for painting. */
export interface PaintContext {
	/** The control's own box id; boxes inside it take ids under it. */
	readonly id: string;
	readonly decoration: ControlDecoration;
	/** The control's mark, arrow or handle, from its pseudo-element's style: undefined where none draws. */
	readonly part: (pseudo: ControlPart) => PartStyle | undefined;
	/** How a text control's placeholder draws, from its `::placeholder` style. */
	readonly placeholder: PlaceholderStyle;
	/** Where the control's scrolled content ended up in the last frame, which it starts this frame from. */
	readonly scrolled?: { readonly x: number; readonly y: number } | undefined;
}

/** The pseudo-elements a control draws a part of itself from. */
export type ControlPart = '::checkmark' | '::picker-icon' | '::-webkit-resizer';

/** A part's text, from its `content`, and its color where it differs from the control's own. */
export interface PartStyle {
	readonly text: string;
	readonly color?: string;
}

/** A placeholder's text color, and whether it draws faint, as an opacity under 1 can in a terminal. */
export type PlaceholderStyle = Readonly<Pick<TextOptions, 'color' | 'attrs'>>;

/** The paint for a form control, or undefined to lay the element out from its children. */
export function paintControl(element: Element, context: PaintContext): ControlPaint | undefined {
	if (element instanceof HTMLInputElement) {
		if (TEXT_FIELD_TYPES.has(element.type)) {
			return paintTextField(element, context);
		}
		if (element.type === 'checkbox' || element.type === 'radio') {
			return paintMark(context);
		}
		if (BUTTON_LABELS.has(element.type)) {
			return paintInputButton(element, context);
		}
	}
	if (element instanceof HTMLSelectElement && isDropDown(element)) {
		return paintDropDown(element, context);
	}
	if (element instanceof HTMLTextAreaElement) {
		return paintTextArea(element, context);
	}
	return undefined;
}

/**
 * A box that fills the control's content box and clips what overflows it, as a browser's
 * native widgets do, so long values stop at the padding. Its text takes `decoration`.
 */
function contentBox(content: Op[], context: PaintContext): Op[] {
	return clippedBox(content, {
		context,
		clip: { horizontal: true, vertical: true },
		width: grow(),
	});
}

function clippedBox(
	content: Op[],
	{
		context: { id, decoration },
		clip,
		width,
	}: { context: PaintContext; clip: Clip; width: SizingAxis },
): Op[] {
	return [
		open(`${id} content`, { layout: { width, height: grow() }, clip }),
		...content.map((op) => ('content' in op ? decorate(op, decoration) : op)),
		close(),
	];
}

type Clip = NonNullable<NonNullable<Parameters<typeof open>[1]>['clip']>;

/** A text op with `decoration` added, keeping the op's own attributes. */
function decorate(op: Op & { attrs?: number }, decoration: ControlDecoration): Op {
	const attrs = (op.attrs ?? 0) | (decoration.attrs ?? 0);
	return { ...decoration, ...op, ...(attrs === 0 ? {} : { attrs }) };
}

/** Input types that paint as a single-line text field. */
const TEXT_FIELD_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'number', 'password']);

/**
 * Whether `element` is a focused text field, which scrolls to its caret from where tty left it last frame. A replay
 * would repeat the offset it asked for then rather than the one tty applied, so it and its ancestors don't replay.
 */
export function scrollsToCaret(element: Element): boolean {
	return (
		element instanceof HTMLInputElement &&
		TEXT_FIELD_TYPES.has(element.type) &&
		hasUserAgentState(element, 'focus')
	);
}

/** Clay's `CLAY_TEXT_WRAP_NONE`: a single-line field clips its value instead of wrapping it. */
const TEXT_WRAP_NONE = 2;

/** The default number of cells a text field shows, from the HTML `size` attribute. */
const DEFAULT_SIZE = 20;

function paintTextField(input: HTMLInputElement, context: PaintContext): ControlPaint {
	// https://html.spec.whatwg.org/multipage/input.html#attr-input-size
	const size = parseInteger(input.getAttributeNS(null, 'size'));
	const value = input.type === 'password' ? '•'.repeat([...input.value].length) : input.value;
	const caret = hasUserAgentState(input, 'focus') ? caretOffset(input) : undefined;
	let content: Op[];
	if (value !== '') {
		content = [text(value, { wrap: TEXT_WRAP_NONE, ...(caret === undefined ? {} : { caret }) })];
	} else {
		content = placeholderText(input, context.placeholder);
		if (caret !== undefined) {
			// The caret sits before the placeholder, or alone in an empty field.
			content =
				content.length > 0 ? content.map((op) => ({ ...op, caret: 0 })) : [text('', { caret: 0 })];
		}
	}
	return {
		width: size !== null && size > 0 ? size : DEFAULT_SIZE,
		height: 1,
		// tty scrolls the value sideways to keep the caret in view. While focused the field starts from where the
		// last frame left it, so the value only moves when the caret would leave the box, as in browsers. A
		// blurred field scrolls back to the start, as Chrome's do (Firefox's keep their scroll).
		ops: clippedBox(content, {
			context,
			clip: {
				horizontal: true,
				vertical: true,
				offset: { x: caret === undefined ? 0 : (context.scrolled?.x ?? 0), y: 0 },
			},
			width: grow(),
		}),
	};
}

/**
 * A checkbox or radio button draws only its `::checkmark`, whose `content` the UA sheet sets per state: □ and ■, ○ and
 * ●, the checked one in the accent color. Its box is as wide as the mark.
 */
function paintMark(context: PaintContext): ControlPaint {
	const mark = partText(context, { pseudo: '::checkmark' });
	// Without a mark the control keeps one blank cell, so it can still be clicked.
	if (!mark || !('content' in mark)) {
		return { width: 1, height: 1, ops: contentBox([], context) };
	}
	// At least a cell a character, so a long neighbor can't squeeze it away; tty measures wide characters wider.
	return { minWidth: [...mark.content].length, height: 1, ops: contentBox([mark], context) };
}

/** A text op for a control's part, or undefined where its style draws none. */
function partText(
	context: PaintContext,
	{ pseudo, ...options }: TextOptions & { pseudo: ControlPart },
): Op | undefined {
	const part = context.part(pseudo);
	if (!part || part.text === '') {
		return undefined;
	}
	return text(part.text, { ...options, ...(part.color ? { color: part.color } : {}) });
}

/** Selects with `multiple` or a `size` over 1 are list boxes, which keep laying out their options. */
function isDropDown(select: HTMLSelectElement): boolean {
	return !select.multiple && select.size <= 1;
}

/**
 * A drop-down shows its selected option and its `::picker-icon`, and is as wide as its widest
 * option, as in browsers. Every distinct label is stacked in a one-row column under the
 * selected one, so tty sizes the column to the widest label in cells and clips the rest.
 */
function paintDropDown(select: HTMLSelectElement, context: PaintContext): ControlPaint {
	const options = listOfOptions(select);
	const selected = options[select.selectedIndex];
	const label = selected ? optionLabel(selected) : '';
	const labels = new Set([label, ...options.map(optionLabel)]);
	labels.delete('');
	const arrow = partText(context, { pseudo: '::picker-icon', wrap: TEXT_WRAP_NONE });
	return {
		height: 1,
		ops: contentBox(
			[
				open(`${context.id} labels`, {
					layout: { direction: 'ttb', height: fixed(1) },
					clip: { vertical: true },
				}),
				...[...labels].map((each) => text(each, { wrap: TEXT_WRAP_NONE })),
				close(),
				...(arrow ? [arrow] : []),
			],
			context,
		),
	};
}

/** https://html.spec.whatwg.org/multipage/form-elements.html#concept-option-label */
function optionLabel(option: HTMLOptionElement): string {
	const label = option.getAttributeNS(null, 'label');
	return label || stripAndCollapseAsciiWhitespace(option.textContent ?? '');
}

/**
 * A text area paints its text in a box `cols` cells wide and `rows` tall (20 by 2 by
 * default), wrapping at words, with its `::-webkit-resizer` handle in the bottom-right corner.
 */
function paintTextArea(textarea: HTMLTextAreaElement, context: PaintContext): ControlPaint {
	// https://html.spec.whatwg.org/multipage/form-elements.html#attr-textarea-cols
	const cols = parseInteger(textarea.getAttributeNS(null, 'cols'));
	const rows = parseInteger(textarea.getAttributeNS(null, 'rows'));
	const { value } = textarea;
	const handle = partText(context, { pseudo: '::-webkit-resizer' });
	return {
		width: cols !== null && cols > 0 ? cols : 20,
		height: rows !== null && rows > 0 ? rows : 2,
		ops: [
			// A horizontal clip stops text wrapping, so only what overflows downward clips here. The
			// box takes the text area's full content width, so a word wider than it doesn't widen it.
			...clippedBox(value !== '' ? [text(value)] : placeholderText(textarea, context.placeholder), {
				context,
				clip: { vertical: true },
				width: percent(1),
			}),
			// The resize handle lets pointer hits through to the text area.
			...(handle
				? [
						open(`${context.id} corner`, {
							floating: {
								attachTo: 'parent',
								attachPoints: { element: 'right-bottom', parent: 'right-bottom' },
								pointerCaptureMode: 'passthrough',
							},
						}),
						handle,
						close(),
					]
				: []),
		],
	};
}

/**
 * Where a focused field's caret sits, in code points as tty counts them: at the focus end of
 * the selection, which is its start when the selection runs backward. Fields that have no
 * selection, such as `email` and `number`, can't be typed in yet, so they show no caret.
 */
function caretOffset(input: HTMLInputElement): number | undefined {
	const offset =
		input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
	if (offset === null) {
		return undefined;
	}
	let codePoints = 0;
	for (const _ of input.value.slice(0, offset)) {
		codePoints++;
	}
	return codePoints;
}

/** tty's dim text attribute, `ATTR_DIM` in its cell.h. tty doesn't export its attribute bits. */
export const TEXT_DIM = 0x02;

/**
 * The placeholder an empty text control shows, in its `::placeholder` style. A text field strips line breaks from it
 * and clips it to one row; a text area wraps it and keeps its line breaks.
 * https://html.spec.whatwg.org/multipage/input.html#attr-input-placeholder
 */
function placeholderText(
	control: HTMLInputElement | HTMLTextAreaElement,
	style: PlaceholderStyle,
): Op[] {
	const hint = control.getAttributeNS(null, 'placeholder') ?? '';
	if (control instanceof HTMLInputElement) {
		const line = hint.replace(/[\r\n]/g, '');
		return line === '' ? [] : [text(line, { wrap: TEXT_WRAP_NONE, ...style })];
	}
	return hint === '' ? [] : [text(hint.replace(/\r\n?/g, '\n'), style)];
}

/**
 * Input types that paint as a button, with the label each shows when it has no `value`.
 * https://html.spec.whatwg.org/multipage/input.html#submit-button-state-(type=submit)
 */
const BUTTON_LABELS = new Map([
	['submit', 'Submit'],
	['reset', 'Reset'],
	['button', ''],
]);

/** A button input shows its `value`, or its type's default label, on one row as wide as the label. */
function paintInputButton(input: HTMLInputElement, context: PaintContext): ControlPaint {
	const label = input.getAttributeNS(null, 'value') ?? BUTTON_LABELS.get(input.type) ?? '';
	return {
		width: [...label].length,
		height: 1,
		ops: contentBox(label === '' ? [] : [text(label, { wrap: TEXT_WRAP_NONE })], context),
	};
}
