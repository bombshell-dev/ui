/* oxlint-disable bombshell-dev/exported-function-async -- DOM event dispatch is synchronous. */
/**
 * The default action of a keydown on a focused text input: resolve the key to
 * an editor op, then apply it to the input's value and selection. Edits fire a
 * cancelable `beforeinput` first and an `input` after.
 */
import {
	type Document,
	type Element,
	getActiveElement,
	HTMLInputElement,
	InputEvent,
	inputSelection,
	isFocusable,
	type KeyboardEvent,
	updateInputSelection,
	updateInputText,
} from '../dom.ts';
import {
	apply,
	type Direction,
	type EditOp,
	Granularity,
	type MoveOp,
	textUpdate,
	updateText,
} from './editor.ts';
import { dispatch } from '../events/event-target.ts';
import { resolve } from './keymap.ts';

const DELETE_INPUT_TYPES: Record<Granularity, Record<Direction, string>> = {
	[Granularity.Character]: {
		backward: 'deleteContentBackward',
		forward: 'deleteContentForward',
	},
	[Granularity.Word]: { backward: 'deleteWordBackward', forward: 'deleteWordForward' },
	[Granularity.UnixWord]: { backward: 'deleteWordBackward', forward: 'deleteWordForward' },
	[Granularity.LineBoundary]: {
		backward: 'deleteSoftLineBackward',
		forward: 'deleteSoftLineForward',
	},
};

function inputType(op: EditOp): string {
	return op.type === 'insert' ? 'insertText' : DELETE_INPUT_TYPES[op.granularity][op.direction];
}

/** A focused input whose caret can move. */
function selectable(target: Element | null): target is HTMLInputElement {
	return (
		target instanceof HTMLInputElement && isFocusable(target) && target.selectionStart !== null
	);
}

/** A focused input whose value can change. */
function editable(target: Element | null): target is HTMLInputElement {
	return selectable(target) && !target.readOnly;
}

function applyMove(input: HTMLInputElement, op: MoveOp): void {
	const state = { text: input.value, ...inputSelection(input, op.direction) };
	const next = apply(state, op);
	// A plain move always collapses, which also clears any direction, even when
	// the caret is already at the edge it moves toward.
	if (op.type === 'move' || next !== state) updateInputSelection(input, next);
}

function applyEdit(input: HTMLInputElement, op: EditOp): void {
	const init = {
		data: op.type === 'insert' ? op.text : null,
		inputType: inputType(op),
		bubbles: true,
		composed: true,
	};
	const proceed = dispatch(input, {
		event: new InputEvent('beforeinput', { ...init, cancelable: true }),
		isTrusted: true,
	});
	// A beforeinput listener may blur, disable or rewrite the input.
	const focused = input.ownerDocument && getActiveElement(input.ownerDocument) === input;
	if (!proceed || !focused || !editable(input)) return;
	const state = { text: input.value, ...inputSelection(input) };
	const update = textUpdate(state, op);
	if (!update) return;
	updateInputText(input, update);
	updateInputSelection(input, updateText(state, update));
	dispatch(input, { event: new InputEvent('input', init), isTrusted: true });
}

export function applyFocusedEdit(document: Document, event: KeyboardEvent): void {
	const target = getActiveElement(document);
	if (!selectable(target)) return;
	const op = resolve(event);
	if (!op) return;
	if (op.type === 'insert' || op.type === 'delete') {
		if (editable(target)) applyEdit(target, op);
	} else {
		applyMove(target, op);
	}
}
