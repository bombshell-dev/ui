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
	isFocusable,
	type KeyboardEvent,
} from '../dom.ts';
import { apply, type DeleteOp, type InsertOp, type MoveOp, Unit } from './editor.ts';
import { dispatch } from '../events.ts';
import { resolve } from './keymap.ts';

const DELETE_INPUT_TYPES: Record<Unit, { backward: string; forward: string }> = {
	[Unit.Char]: { backward: 'deleteContentBackward', forward: 'deleteContentForward' },
	[Unit.Word]: { backward: 'deleteWordBackward', forward: 'deleteWordForward' },
	[Unit.Line]: { backward: 'deleteSoftLineBackward', forward: 'deleteSoftLineForward' },
};

function inputType(op: InsertOp | DeleteOp): string {
	if (op.type === 'insert') return 'insertText';
	const names = DELETE_INPUT_TYPES[op.unit];
	return op.dir < 0 ? names.backward : names.forward;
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

function moveSelection(input: HTMLInputElement, op: MoveOp): void {
	const state = { text: input.value, ...input._selection(op.dir) };
	const next = apply(state, op);
	if (next === state) return;
	if (op.extend) {
		input._extend(next);
	} else {
		input._collapse(next.focus);
	}
}

function edit(input: HTMLInputElement, op: InsertOp | DeleteOp): void {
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
	if (!proceed || !editable(input)) return;
	const state = { text: input.value, ...input._selection() };
	const next = apply(state, op);
	if (next.text === state.text) return;
	input._replace(next.text, next.focus);
	dispatch(input, { event: new InputEvent('input', init), isTrusted: true });
}

export function editFocusedInput(document: Document, event: KeyboardEvent): void {
	const target = getActiveElement(document);
	if (!selectable(target)) return;
	const op = resolve(event);
	if (op?.type === 'move') {
		moveSelection(target, op);
	} else if (op && editable(target)) {
		edit(target, op);
	}
}
