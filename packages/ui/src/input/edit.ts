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
import { apply, type Direction, type EditorOp, type EditorState } from './editor.ts';
import { dispatch } from '../events.ts';
import { resolve } from './keymap.ts';

const INPUT_TYPES = {
	char: ['deleteContentBackward', 'deleteContentForward'],
	word: ['deleteWordBackward', 'deleteWordForward'],
	line: ['deleteSoftLineBackward', 'deleteSoftLineForward'],
} as const;

function inputType(op: Exclude<EditorOp, { type: 'move' }>): string {
	return op.type === 'insert' ? 'insertText' : INPUT_TYPES[op.unit][op.dir < 0 ? 0 : 1];
}

function editable(target: Element | null): target is HTMLInputElement {
	return (
		target instanceof HTMLInputElement && isFocusable(target) && target.selectionStart !== null
	);
}

/**
 * A selection without an explicit direction is anchored on the side opposite
 * the motion, so shift+left from `setSelectionRange(1, 4)` grows it to the left.
 */
function stateOf(input: HTMLInputElement, dir: Direction): EditorState {
	const start = input.selectionStart!;
	const end = input.selectionEnd!;
	const direction = input.selectionDirection;
	const backward = direction === 'backward' || (direction === 'none' && dir < 0);
	return { text: input.value, anchor: backward ? end : start, focus: backward ? start : end };
}

function select(
	input: HTMLInputElement,
	{ anchor, focus, extend }: Pick<EditorState, 'anchor' | 'focus'> & { extend: boolean },
): void {
	const direction = !extend
		? 'none'
		: focus < anchor
			? 'backward'
			: focus > anchor
				? 'forward'
				: input.selectionDirection!;
	const selection = { start: Math.min(anchor, focus), end: Math.max(anchor, focus), direction };
	input._commit(input.value, selection, extend && anchor !== focus);
}

export function editFocusedInput(document: Document, event: KeyboardEvent): void {
	const target = getActiveElement(document);
	if (!editable(target)) return;
	const op = resolve(event);
	if (!op) return;

	if (op.type === 'move') {
		const state = stateOf(target, op.dir);
		const next = apply(state, op);
		if (next !== state) select(target, { ...next, extend: Boolean(op.extend) });
		return;
	}

	if (target.readOnly) return;
	const init = {
		data: op.type === 'insert' ? op.text : null,
		inputType: inputType(op),
		bubbles: true,
		composed: true,
	};
	const proceed = dispatch(target, {
		event: new InputEvent('beforeinput', { ...init, cancelable: true }),
		isTrusted: true,
	});
	// A beforeinput listener may blur, disable or rewrite the input.
	if (!proceed || !editable(target) || target.readOnly) return;
	const state = stateOf(target, op.type === 'delete' ? op.dir : 1);
	const next = apply(state, op);
	if (next.text === state.text) return;
	target._commit(next.text, { start: next.focus, end: next.focus, direction: 'none' });
	dispatch(target, { event: new InputEvent('input', init), isTrusted: true });
}
