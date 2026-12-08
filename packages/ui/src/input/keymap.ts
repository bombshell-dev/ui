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
	isSingleGrapheme,
	type MoveOp,
	Unit,
} from './editor.ts';

export interface KeyStroke {
	readonly key: string;
	readonly ctrlKey: boolean;
	readonly altKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
	readonly isComposing: boolean;
}

function move(unit: Unit, dir: Direction): MoveOp {
	return { type: 'move', unit, dir };
}

function del(unit: Unit, dir: Direction): DeleteOp {
	return { type: 'delete', unit, dir };
}

/** Unmodified keys that move the caret; shift extends the selection instead. */
const MOTIONS: Record<string, MoveOp> = {
	ArrowLeft: move(Unit.Char, -1),
	ArrowRight: move(Unit.Char, 1),
	ArrowUp: move(Unit.Line, -1),
	ArrowDown: move(Unit.Line, 1),
	Home: move(Unit.Line, -1),
	End: move(Unit.Line, 1),
};

/** Arrows held with ctrl or alt move by word; shift extends here too. */
const WORD_MOTIONS: Record<string, MoveOp> = {
	ArrowLeft: move(Unit.Word, -1),
	ArrowRight: move(Unit.Word, 1),
};

const EDITS: Record<string, DeleteOp> = {
	Backspace: del(Unit.Char, -1),
	Delete: del(Unit.Char, 1),
};

const CTRL: Record<string, EditorOp> = {
	a: move(Unit.Line, -1),
	e: move(Unit.Line, 1),
	b: move(Unit.Char, -1),
	f: move(Unit.Char, 1),
	h: del(Unit.Char, -1),
	d: del(Unit.Char, 1),
	w: del(Unit.Word, -1),
	u: del(Unit.Line, -1),
	k: del(Unit.Line, 1),
};

const ALT: Record<string, EditorOp> = {
	b: move(Unit.Word, -1),
	f: move(Unit.Word, 1),
	d: del(Unit.Word, 1),
	Backspace: del(Unit.Word, -1),
	Delete: del(Unit.Word, 1),
};

const CONTROL_CHARACTER = /[\p{Cc}\p{Cs}]/u;

/** A printable key's `key` is the text it produces: one grapheme, no controls. */
function printable(key: string): boolean {
	return !CONTROL_CHARACTER.test(key) && isSingleGrapheme(key);
}

function withShift(motion: MoveOp, shiftKey: boolean): MoveOp {
	return shiftKey ? { ...motion, extend: true } : motion;
}

export function resolve(stroke: KeyStroke): EditorOp | undefined {
	const { key, ctrlKey, altKey, metaKey, shiftKey, isComposing } = stroke;
	if (isComposing || metaKey || (ctrlKey && altKey)) return undefined;

	if (ctrlKey || altKey) {
		const motion = WORD_MOTIONS[key];
		if (motion) return withShift(motion, shiftKey);
		return ctrlKey ? CTRL[key.toLowerCase()] : ALT[key];
	}

	const motion = MOTIONS[key];
	if (motion) return withShift(motion, shiftKey);
	if (EDITS[key]) return EDITS[key];
	if (printable(key)) return { type: 'insert', text: key };
	return undefined;
}
