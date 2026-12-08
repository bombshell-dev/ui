/**
 * The default key bindings of a focused text input. Where terminal (readline)
 * and browser conventions clash, the terminal wins: `ctrl+a` moves to the
 * start of the line instead of selecting all.
 *
 * Only editing lives here. Submit, cancel, history and list navigation belong
 * to whatever owns the input, which sees every keydown first and can cancel it.
 */
import { type Direction, type EditorOp, Unit } from './editor.ts';

export interface KeyStroke {
	readonly key: string;
	readonly ctrlKey: boolean;
	readonly altKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
	readonly isComposing: boolean;
}

type MoveOp = Extract<EditorOp, { type: 'move' }>;

const move = (unit: Unit, dir: Direction): MoveOp => ({ type: 'move', unit, dir, extend: false });
const del = (unit: Unit, dir: Direction): EditorOp => ({ type: 'delete', unit, dir });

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

/** Keys whose unmodified meaning is a motion; shift extends the selection. */
const MOTIONS: Record<string, [Unit, Direction]> = {
	ArrowLeft: [Unit.Char, -1],
	ArrowRight: [Unit.Char, 1],
	ArrowUp: [Unit.Line, -1],
	ArrowDown: [Unit.Line, 1],
	Home: [Unit.Line, -1],
	End: [Unit.Line, 1],
};

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A printable key's `key` is the text it produces: one grapheme, no controls. */
function printable(key: string): boolean {
	if (/[\p{Cc}\p{Cs}]/u.test(key)) return false;
	const [first, second] = graphemes.segment(key);
	return first !== undefined && second === undefined;
}

export function resolve(stroke: KeyStroke): EditorOp | undefined {
	const { key, ctrlKey, altKey, metaKey, shiftKey } = stroke;
	if (stroke.isComposing || metaKey || (ctrlKey && altKey)) return undefined;

	if (ctrlKey || altKey) {
		if (key === 'ArrowLeft' || key === 'ArrowRight') {
			return { ...move(Unit.Word, key === 'ArrowLeft' ? -1 : 1), extend: shiftKey };
		}
		return ctrlKey ? CTRL[key.toLowerCase()] : ALT[key];
	}

	const motion = MOTIONS[key];
	if (motion) return { ...move(...motion), extend: shiftKey };
	if (key === 'Backspace') return del(Unit.Char, -1);
	if (key === 'Delete') return del(Unit.Char, 1);
	if (printable(key)) return { type: 'insert', text: key };
	return undefined;
}
