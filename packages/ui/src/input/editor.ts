/**
 * A pure single-line editing state machine. It holds no element and emits no
 * events: callers apply an {@link EditorOp} to an {@link EditorState} and get
 * the next state back.
 *
 * Offsets are UTF-16 code units, like `selectionStart`, but character motion
 * and deletion step over whole grapheme clusters so emoji, ZWJ sequences and
 * combining marks are never split.
 */

export interface EditorState {
	readonly text: string;
	/** The end of the selection that stays put while it is extended. */
	readonly anchor: number;
	/** The end of the selection that moves; the caret when collapsed. */
	readonly focus: number;
}

export type Direction = -1 | 1;

export const Unit = {
	Char: 'char',
	Word: 'word',
	Line: 'line',
} as const;

export type Unit = (typeof Unit)[keyof typeof Unit];

export type EditorOp =
	| { type: 'insert'; text: string }
	| { type: 'delete'; unit: Unit; dir: Direction }
	| { type: 'move'; unit: Unit; dir: Direction; extend?: boolean };

interface Cursor {
	offset: number;
	dir: Direction;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function charBoundary(text: string, { offset, dir }: Cursor): number {
	const segments = graphemes.segment(text);
	if (dir < 0) {
		return offset > 0 ? segments.containing(offset - 1)!.index : 0;
	}
	const segment = segments.containing(offset);
	return segment ? segment.index + segment.segment.length : text.length;
}

function isWhitespace(character: string): boolean {
	return character === ' ' || character === '\t';
}

/** readline's word boundary: skip whitespace, then skip non-whitespace. */
function wordBoundary(text: string, { offset, dir }: Cursor): number {
	let i = offset;
	if (dir < 0) {
		while (i > 0 && isWhitespace(text[i - 1]!)) i--;
		while (i > 0 && !isWhitespace(text[i - 1]!)) i--;
	} else {
		while (i < text.length && isWhitespace(text[i]!)) i++;
		while (i < text.length && !isWhitespace(text[i]!)) i++;
	}
	return i;
}

function boundary(text: string, cursor: Cursor & { unit: Unit }): number {
	switch (cursor.unit) {
		case Unit.Char:
			return charBoundary(text, cursor);
		case Unit.Word:
			return wordBoundary(text, cursor);
		case Unit.Line:
			return cursor.dir < 0 ? 0 : text.length;
	}
}

function replace(
	text: string,
	{ start, end, insert }: { start: number; end: number; insert: string },
): EditorState {
	const caret = start + insert.length;
	return { text: text.slice(0, start) + insert + text.slice(end), anchor: caret, focus: caret };
}

/** Apply one op, returning the same object when nothing changes. */
export function apply(state: EditorState, op: EditorOp): EditorState {
	const { text, anchor, focus } = state;
	const start = Math.min(anchor, focus);
	const end = Math.max(anchor, focus);
	let next: EditorState;
	switch (op.type) {
		case 'insert':
			next = replace(text, { start, end, insert: op.text });
			break;
		case 'delete': {
			if (start !== end) {
				next = replace(text, { start, end, insert: '' });
				break;
			}
			const to = boundary(text, { offset: focus, unit: op.unit, dir: op.dir });
			next = replace(text, { start: Math.min(focus, to), end: Math.max(focus, to), insert: '' });
			break;
		}
		case 'move': {
			if (op.extend) {
				next = {
					text,
					anchor,
					focus: boundary(text, { offset: focus, unit: op.unit, dir: op.dir }),
				};
				break;
			}
			// A collapsing move starts from the selection's edge in its direction;
			// a character move only collapses an existing selection.
			const from = op.dir < 0 ? start : end;
			const caret =
				op.unit === Unit.Char && start !== end
					? from
					: boundary(text, { offset: from, unit: op.unit, dir: op.dir });
			next = { text, anchor: caret, focus: caret };
			break;
		}
	}
	return next.text === text && next.anchor === anchor && next.focus === focus ? state : next;
}
