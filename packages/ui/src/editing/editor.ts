/**
 * A pure single-line editing state machine. It holds no element and emits no
 * events: callers apply an {@link EditorOp} to an {@link EditorState} and get
 * the next state back.
 *
 * Names follow the platform where it has them: edits produce a
 * {@link TextUpdate} shaped like EditContext's `updateText()`, motion uses
 * `Selection.modify()`'s directions and granularities, and selections are
 * an anchor and a focus as in the Selection API.
 *
 * Offsets are UTF-16 code units, like `selectionStart`, but character motion
 * and deletion step over whole grapheme clusters so emoji, ZWJ sequences and
 * combining marks are never split.
 */

export interface SelectionOffsets {
	/** The end of the selection that stays put while it is extended. */
	readonly anchor: number;
	/** The end of the selection that moves; the caret when collapsed. */
	readonly focus: number;
}

export interface EditorState extends SelectionOffsets {
	readonly text: string;
}

/** Replace `rangeStart`..`rangeEnd` with `text`, as EditContext's `updateText()`. */
export interface TextUpdate {
	readonly rangeStart: number;
	readonly rangeEnd: number;
	readonly text: string;
}

export type Direction = 'forward' | 'backward';

export const Granularity = {
	Character: 'character',
	/** A run of letters and digits. */
	Word: 'word',
	/** A run of anything but blanks, as in readline's `unix-word-rubout`. */
	UnixWord: 'unixword',
	LineBoundary: 'lineboundary',
} as const;

export type Granularity = (typeof Granularity)[keyof typeof Granularity];

export interface InsertOp {
	readonly type: 'insert';
	readonly text: string;
}

export interface DeleteOp {
	readonly type: 'delete';
	readonly direction: Direction;
	readonly granularity: Granularity;
}

/** `move` collapses the selection; `extend` moves only its focus. */
export interface MoveOp {
	readonly type: 'move' | 'extend';
	readonly direction: Direction;
	readonly granularity: Granularity;
}

export type EditOp = InsertOp | DeleteOp;
export type EditorOp = EditOp | MoveOp;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function isSingleGrapheme(text: string): boolean {
	const [first, second] = graphemes.segment(text);
	return first !== undefined && second === undefined;
}

interface Step {
	readonly from: number;
	readonly direction: Direction;
	readonly granularity: Granularity;
}

function graphemeBoundary(text: string, { from, direction }: Step): number {
	const segments = graphemes.segment(text);
	if (direction === 'backward') {
		return from > 0 ? segments.containing(from - 1)!.index : 0;
	}
	const segment = segments.containing(from);
	return segment ? segment.index + segment.segment.length : text.length;
}

type InWord = (segment: Intl.SegmentData) => boolean;

/** Alt+B, Alt+F and Alt+D: letters and digits, so punctuation ends a word. */
const isAlphanumeric: InWord = ({ segment }) => /^[\p{L}\p{N}]/u.test(segment);

/** Ctrl+W: anything but blanks, so a whole path is one word. */
const isNonBlank: InWord = ({ segment }) => segment !== ' ' && segment !== '\t';

/**
 * readline's word boundary: skip to the nearest word, then to its far end. It
 * walks grapheme clusters, so none is ever split.
 */
function wordBoundary(
	text: string,
	{ from, direction, inWord }: Step & { inWord: InWord },
): number {
	const segments = [...graphemes.segment(text)];
	if (direction === 'backward') {
		let i = segments.findLastIndex((segment) => segment.index < from);
		while (i >= 0 && !inWord(segments[i]!)) i--;
		while (i >= 0 && inWord(segments[i]!)) i--;
		return i < 0 ? 0 : segments[i + 1]!.index;
	}
	let i = segments.findIndex((segment) => segment.index + segment.segment.length > from);
	if (i < 0) return text.length;
	while (i < segments.length && !inWord(segments[i]!)) i++;
	while (i < segments.length && inWord(segments[i]!)) i++;
	return i < segments.length ? segments[i]!.index : text.length;
}

/** Where one step in `direction` at `granularity` lands. */
function boundary(text: string, step: Step): number {
	switch (step.granularity) {
		case Granularity.Character:
			return graphemeBoundary(text, step);
		case Granularity.Word:
			return wordBoundary(text, { ...step, inWord: isAlphanumeric });
		case Granularity.UnixWord:
			return wordBoundary(text, { ...step, inWord: isNonBlank });
		case Granularity.LineBoundary:
			return step.direction === 'backward' ? 0 : text.length;
	}
}

function range(a: number, b: number): Pick<TextUpdate, 'rangeStart' | 'rangeEnd'> {
	return a < b ? { rangeStart: a, rangeEnd: b } : { rangeStart: b, rangeEnd: a };
}

/** The update an edit makes, or `undefined` when it would change nothing. */
export function textUpdate(state: EditorState, op: EditOp): TextUpdate | undefined {
	const { text, anchor, focus } = state;
	if (op.type === 'insert') {
		return op.text === '' && anchor === focus
			? undefined
			: { ...range(anchor, focus), text: op.text };
	}
	// A selection is deleted whole, whatever the granularity.
	const to =
		anchor !== focus
			? anchor
			: boundary(text, { from: focus, direction: op.direction, granularity: op.granularity });
	return to === focus ? undefined : { ...range(focus, to), text: '' };
}

/** Apply an update, leaving the caret after the inserted text. */
export function updateText(state: EditorState, update: TextUpdate): EditorState {
	const { text } = state;
	const caret = update.rangeStart + update.text.length;
	return {
		text: text.slice(0, update.rangeStart) + update.text + text.slice(update.rangeEnd),
		anchor: caret,
		focus: caret,
	};
}

function moveSelection(state: EditorState, op: MoveOp): EditorState {
	const { text, anchor, focus } = state;
	const step = { direction: op.direction, granularity: op.granularity };
	if (op.type === 'extend') {
		return { text, anchor, focus: boundary(text, { from: focus, ...step }) };
	}
	const { rangeStart, rangeEnd } = range(anchor, focus);
	const edge = op.direction === 'backward' ? rangeStart : rangeEnd;
	if (op.granularity === Granularity.Character && rangeStart !== rangeEnd) {
		// Left or right with a selection collapses it to that edge without moving.
		return { text, anchor: edge, focus: edge };
	}
	const caret = boundary(text, { from: edge, ...step });
	return { text, anchor: caret, focus: caret };
}

/** Apply one op, returning the same object when nothing changes. */
export function apply(state: EditorState, op: EditorOp): EditorState {
	if (op.type === 'insert' || op.type === 'delete') {
		const update = textUpdate(state, op);
		return update ? updateText(state, update) : state;
	}
	const next = moveSelection(state, op);
	return next.anchor === state.anchor && next.focus === state.focus ? state : next;
}
