/**
 * The default key bindings of a focused text input. Where terminal (readline)
 * and browser conventions clash, the terminal wins: `ctrl+a` moves to the
 * start of the line instead of selecting all.
 *
 * Only editing lives here. Submit, cancel, history and list navigation belong
 * to whatever owns the input, which sees every keydown first and can cancel it.
 */
import {
	type DeleteOp,
	type Direction,
	type EditorOp,
	Granularity,
	isSingleGrapheme,
	type MoveOp,
} from './editor.ts';

export interface KeyStroke {
	readonly key: string;
	readonly ctrlKey: boolean;
	readonly altKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
	readonly isComposing: boolean;
}

const { Character, Word, UnixWord, LineBoundary } = Granularity;

function move(granularity: Granularity, direction: Direction): MoveOp {
	return { type: 'move', direction, granularity };
}

function del(granularity: Granularity, direction: Direction): DeleteOp {
	return { type: 'delete', direction, granularity };
}

/** Unmodified keys that move the caret. */
const MOTIONS = new Map<string, MoveOp>([
	['ArrowLeft', move(Character, 'backward')],
	['ArrowRight', move(Character, 'forward')],
	['ArrowUp', move(LineBoundary, 'backward')],
	['ArrowDown', move(LineBoundary, 'forward')],
	['Home', move(LineBoundary, 'backward')],
	['End', move(LineBoundary, 'forward')],
]);

/** Arrows held with ctrl or alt move by word. */
const WORD_MOTIONS = new Map<string, MoveOp>([
	['ArrowLeft', move(Word, 'backward')],
	['ArrowRight', move(Word, 'forward')],
]);

const EDITS = new Map<string, DeleteOp>([
	['Backspace', del(Character, 'backward')],
	['Delete', del(Character, 'forward')],
]);

const CTRL = new Map<string, EditorOp>([
	['a', move(LineBoundary, 'backward')],
	['e', move(LineBoundary, 'forward')],
	['b', move(Character, 'backward')],
	['f', move(Character, 'forward')],
	['h', del(Character, 'backward')],
	['d', del(Character, 'forward')],
	['w', del(UnixWord, 'backward')],
	['u', del(LineBoundary, 'backward')],
	['k', del(LineBoundary, 'forward')],
]);

const ALT = new Map<string, EditorOp>([
	['b', move(Word, 'backward')],
	['f', move(Word, 'forward')],
	['d', del(Word, 'forward')],
	['Backspace', del(Word, 'backward')],
	['Delete', del(Word, 'forward')],
]);

const CONTROL_CHARACTER = /[\p{Cc}\p{Cs}]/u;

/** A printable key's `key` is the text it produces: one grapheme, no controls. */
function printable(key: string): boolean {
	return !CONTROL_CHARACTER.test(key) && isSingleGrapheme(key);
}

/** Shift turns a motion into an extension, as in `^A` vs `^⇧A` on macOS. Edits ignore it. */
function withShift<Op extends EditorOp>(op: Op, shiftKey: boolean): Op {
	return shiftKey && op.type === 'move' ? { ...op, type: 'extend' } : op;
}

export function resolve(stroke: KeyStroke): EditorOp | undefined {
	const { key, ctrlKey, altKey, metaKey, shiftKey, isComposing } = stroke;
	if (isComposing || metaKey || (ctrlKey && altKey)) return undefined;

	if (ctrlKey || altKey) {
		const motion = WORD_MOTIONS.get(key);
		if (motion) return withShift(motion, shiftKey);
		// Letter chords match whatever the case, so caps lock doesn't break them.
		const name = key.length === 1 ? key.toLowerCase() : key;
		const op = (ctrlKey ? CTRL : ALT).get(name);
		return op && withShift(op, shiftKey);
	}

	const motion = MOTIONS.get(key);
	if (motion) return withShift(motion, shiftKey);
	const edit = EDITS.get(key);
	if (edit) return edit;
	if (printable(key)) return { type: 'insert', text: key };
	return undefined;
}
