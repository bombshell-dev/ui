/**
 * A pure single-line editing state machine. It holds no element and emits no
 * events: callers apply an {@link EditorOp} to an {@link EditorState} and get
 * the next state back.
 *
 * Offsets are UTF-16 code units, like `selectionStart`, but character motion
 * and deletion step over whole grapheme clusters so emoji, ZWJ sequences and
 * combining marks are never split.
 */

export interface Selection {
	/** The end of the selection that stays put while it is extended. */
	readonly anchor: number;
	/** The end of the selection that moves; the caret when collapsed. */
	readonly focus: number;
}

export interface EditorState extends Selection {
	readonly text: string;
}

export type Direction = -1 | 1;

export const Unit = {
	Char: 'char',
	Word: 'word',
	Line: 'line',
} as const;

export type Unit = (typeof Unit)[keyof typeof Unit];

export interface InsertOp {
	readonly type: 'insert';
	readonly text: string;
}

export interface DeleteOp {
	readonly type: 'delete';
	readonly unit: Unit;
	readonly dir: Direction;
}

export interface MoveOp {
	readonly type: 'move';
	readonly unit: Unit;
	readonly dir: Direction;
	/** Move only the focus, growing or shrinking the selection. */
	readonly extend?: boolean;
}

export type EditorOp = InsertOp | DeleteOp | MoveOp;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function isSingleGrapheme(text: string): boolean {
	const [first, second] = graphemes.segment(text);
	return first !== undefined && second === undefined;
}

interface Step {
	readonly from: number;
	readonly unit: Unit;
	readonly dir: Direction;
}

function graphemeBoundary(text: string, { from, dir }: Step): number {
	const segments = graphemes.segment(text);
	if (dir < 0) {
		return from > 0 ? segments.containing(from - 1)!.index : 0;
	}
	const segment = segments.containing(from);
	return segment ? segment.index + segment.segment.length : text.length;
}

function isWhitespace(character: string): boolean {
	return character === ' ' || character === '\t';
}

/** readline's word boundary: skip whitespace, then skip non-whitespace. */
function wordBoundary(text: string, { from, dir }: Step): number {
	let i = from;
	if (dir < 0) {
		while (i > 0 && isWhitespace(text[i - 1]!)) i--;
		while (i > 0 && !isWhitespace(text[i - 1]!)) i--;
	} else {
		while (i < text.length && isWhitespace(text[i]!)) i++;
		while (i < text.length && !isWhitespace(text[i]!)) i++;
	}
	return i;
}

/** Where one step of `unit` in `dir` lands. */
function boundary(text: string, step: Step): number {
	switch (step.unit) {
		case Unit.Char:
			return graphemeBoundary(text, step);
		case Unit.Word:
			return wordBoundary(text, step);
		case Unit.Line:
			return step.dir < 0 ? 0 : text.length;
	}
}

interface Range {
	readonly start: number;
	readonly end: number;
}

function span(a: number, b: number): Range {
	return a < b ? { start: a, end: b } : { start: b, end: a };
}

function replace(text: string, { start, end, content }: Range & { content: string }): EditorState {
	const caret = start + content.length;
	return { text: text.slice(0, start) + content + text.slice(end), anchor: caret, focus: caret };
}

function insert(state: EditorState, op: InsertOp): EditorState {
	return replace(state.text, { ...span(state.anchor, state.focus), content: op.text });
}

function remove(state: EditorState, op: DeleteOp): EditorState {
	const { text, anchor, focus } = state;
	if (anchor !== focus) {
		// A selection is deleted whole, whatever the unit.
		return replace(text, { ...span(anchor, focus), content: '' });
	}
	const to = boundary(text, { from: focus, unit: op.unit, dir: op.dir });
	return replace(text, { ...span(focus, to), content: '' });
}

function move(state: EditorState, op: MoveOp): EditorState {
	const { text, anchor, focus } = state;
	if (op.extend) {
		return { text, anchor, focus: boundary(text, { from: focus, unit: op.unit, dir: op.dir }) };
	}
	const { start, end } = span(anchor, focus);
	const edge = op.dir < 0 ? start : end;
	if (op.unit === Unit.Char && start !== end) {
		// Left or right with a selection collapses it to that edge without moving.
		return { text, anchor: edge, focus: edge };
	}
	const caret = boundary(text, { from: edge, unit: op.unit, dir: op.dir });
	return { text, anchor: caret, focus: caret };
}

/** Apply one op, returning the same object when nothing changes. */
export function apply(state: EditorState, op: EditorOp): EditorState {
	let next: EditorState;
	switch (op.type) {
		case 'insert':
			next = insert(state, op);
			break;
		case 'delete':
			next = remove(state, op);
			break;
		case 'move':
			next = move(state, op);
			break;
	}
	const unchanged =
		next.text === state.text && next.anchor === state.anchor && next.focus === state.focus;
	return unchanged ? state : next;
}
