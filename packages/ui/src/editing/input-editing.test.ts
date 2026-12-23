import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeKeyboardEvent } from '../events/native-dispatch.ts';
import {
	createHTMLDocument,
	type HTMLDocument,
	type HTMLInputElement,
	type InputEvent,
	type KeyboardEvent,
} from '../dom.ts';

type Key = Omit<NativeKeyboardEvent, 'type'>;

interface Harness {
	document: HTMLDocument;
	input: HTMLInputElement;
	log: string[];
	press: (...keys: (string | Key)[]) => void;
	type: (text: string) => void;
	state: () => [string, number | null, number | null];
}

function setup(value = '', { readOnly = false } = {}): Harness {
	const document = createHTMLDocument(() => {});
	const input = document.createElement('input') as HTMLInputElement;
	input.value = value;
	input.readOnly = readOnly;
	document.body!.appendChild(input);
	input.focus();
	const dispatch = createNativeDispatch(document);
	const log: string[] = [];
	for (const type of ['beforeinput', 'input']) {
		input.addEventListener(type, (event) => {
			const { inputType, data } = event as InputEvent;
			log.push(`${type}:${inputType}:${data ?? ''}`);
		});
	}
	const press = (...keys: (string | Key)[]): void => {
		for (const key of keys) {
			const init = typeof key === 'string' ? { key } : key;
			dispatch({ type: 'keydown', ...init });
			dispatch({ type: 'keyup', ...init });
		}
	};
	const type = (text: string): void => {
		for (const { segment } of new Intl.Segmenter().segment(text)) press(segment);
	};
	const state = (): ReturnType<Harness['state']> => [
		input.value,
		input.selectionStart,
		input.selectionEnd,
	];
	return { document, input, press, type, log, state };
}

describe('text input editing', () => {
	it('inserts typed characters with beforeinput and input', () => {
		const { type, log, state } = setup();
		type('hi');
		expect(state()).toEqual(['hi', 2, 2]);
		expect(log).toEqual([
			'beforeinput:insertText:h',
			'input:insertText:h',
			'beforeinput:insertText:i',
			'input:insertText:i',
		]);
	});

	it('replaces the selection when typing', () => {
		const { input, type, state } = setup('hello');
		input.setSelectionRange(1, 4);
		type('a');
		expect(state()).toEqual(['hao', 2, 2]);
	});

	it('honors a canceled beforeinput', () => {
		const { input, type, state } = setup('x');
		input.addEventListener('beforeinput', (event) => event.preventDefault());
		type('y');
		expect(state()).toEqual(['x', 1, 1]);
	});

	it('honors a canceled keydown', () => {
		const { input, press, state, log } = setup('x');
		input.addEventListener('keydown', (event) => event.preventDefault());
		press('y', 'Backspace', 'ArrowLeft');
		expect(state()).toEqual(['x', 1, 1]);
		expect(log).toEqual([]);
	});

	it('deletes whole graphemes with Backspace and Delete', () => {
		const { input, press, state, log } = setup('a👍🏽b');
		input.setSelectionRange(5, 5);
		press('Backspace');
		expect(state()).toEqual(['ab', 1, 1]);
		press('Delete');
		expect(state()).toEqual(['a', 1, 1]);
		expect(log).toEqual([
			'beforeinput:deleteContentBackward:',
			'input:deleteContentBackward:',
			'beforeinput:deleteContentForward:',
			'input:deleteContentForward:',
		]);
	});

	it('fires no input event when there is nothing to delete', () => {
		const { input, press, state, log } = setup('a');
		input.setSelectionRange(0, 0);
		press('Backspace');
		expect(state()).toEqual(['a', 0, 0]);
		expect(log).toEqual(['beforeinput:deleteContentBackward:']);
	});

	it('deletes the selection with Backspace or Delete', () => {
		const { input, press, state } = setup('hello');
		input.setSelectionRange(1, 4);
		press('Delete');
		expect(state()).toEqual(['ho', 1, 1]);
	});

	it('moves the caret by grapheme and collapses selections to their edge', () => {
		const { input, press, state } = setup('a👍🏽b');
		press('ArrowLeft');
		expect(state()).toEqual(['a👍🏽b', 5, 5]);
		press('ArrowLeft');
		expect(state()).toEqual(['a👍🏽b', 1, 1]);
		input.setSelectionRange(1, 5);
		press('ArrowRight');
		expect(state()).toEqual(['a👍🏽b', 5, 5]);
		input.setSelectionRange(1, 5);
		press('ArrowLeft');
		expect(state()).toEqual(['a👍🏽b', 1, 1]);
		press('ArrowDown');
		expect(state()).toEqual(['a👍🏽b', 6, 6]);
		press('ArrowUp');
		expect(state()).toEqual(['a👍🏽b', 0, 0]);
	});

	it('extends the selection with Shift+arrows', () => {
		const { input, press, state } = setup('hello');
		input.setSelectionRange(2, 2);
		press({ key: 'ArrowRight', shiftKey: true }, { key: 'ArrowRight', shiftKey: true });
		expect(state()).toEqual(['hello', 2, 4]);
		expect(input.selectionDirection).toBe('forward');
		press(
			{ key: 'ArrowLeft', shiftKey: true },
			{ key: 'ArrowLeft', shiftKey: true },
			{ key: 'ArrowLeft', shiftKey: true },
		);
		expect(state()).toEqual(['hello', 1, 2]);
		expect(input.selectionDirection).toBe('backward');
		press({ key: 'ArrowDown', shiftKey: true });
		expect(state()).toEqual(['hello', 2, 5]);
		expect(input.selectionDirection).toBe('forward');
	});

	it('has no direction once an extended selection collapses onto its anchor', () => {
		const { input, press, state } = setup('hello');
		input.setSelectionRange(2, 2);
		press({ key: 'ArrowRight', shiftKey: true }, { key: 'ArrowLeft', shiftKey: true });
		expect(state()).toEqual(['hello', 2, 2]);
		expect(input.selectionDirection).toBe('none');
	});

	it('resets the direction of a collapsed selection even when an arrow cannot move', () => {
		const { input, press, state } = setup('abc');
		input.setSelectionRange(0, 0, 'backward');
		press('ArrowLeft');
		expect(state()).toEqual(['abc', 0, 0]);
		expect(input.selectionDirection).toBe('none');
	});

	it('ignores key names that collide with Object.prototype', () => {
		const { press, state } = setup('ab');
		press('constructor', { key: 'toString', ctrlKey: true }, 'x');
		expect(state()).toEqual(['abx', 3, 3]);
	});

	it('skips the edit when a beforeinput listener moves focus away', () => {
		const { document, input, type, state, log } = setup('abc');
		const button = document.createElement('button') as HTMLInputElement;
		document.body!.appendChild(button);
		input.addEventListener('beforeinput', () => button.focus());
		type('x');
		expect(document.activeElement).toBe(button);
		expect(state()).toEqual(['abc', 3, 3]);
		expect(log).toEqual(['beforeinput:insertText:x']);
	});

	it('moves but does not edit a read-only input', () => {
		const { press, type, state, log } = setup('ab', { readOnly: true });
		press('ArrowLeft');
		expect(state()).toEqual(['ab', 1, 1]);
		type('x');
		press('Backspace');
		expect(state()).toEqual(['ab', 1, 1]);
		expect(log).toEqual([]);
	});
});

describe('terminal bindings', () => {
	const ctrl = (key: string): Key => ({ key, ctrlKey: true });
	const alt = (key: string): Key => ({ key, altKey: true });

	it('inserts multi-codepoint graphemes typed as one key', () => {
		const { type, state } = setup();
		type('👍🏽🇺🇸');
		expect(state()).toEqual(['👍🏽🇺🇸', 8, 8]);
	});

	it('moves with ctrl+a/e and Home/End instead of selecting all', () => {
		const { press, state } = setup('hello');
		press(ctrl('a'));
		expect(state()).toEqual(['hello', 0, 0]);
		press(ctrl('e'));
		expect(state()).toEqual(['hello', 5, 5]);
		press('Home', { key: 'End', shiftKey: true });
		expect(state()).toEqual(['hello', 0, 5]);
	});

	it('deletes words and lines with readline input types', () => {
		const { press, state, log } = setup('rm -rf build');
		press(ctrl('w'));
		expect(state()).toEqual(['rm -rf ', 7, 7]);
		press(alt('Backspace'));
		expect(state()).toEqual(['rm -', 4, 4]);
		press(ctrl('u'));
		expect(state()).toEqual(['', 0, 0]);
		expect(log.filter((entry) => entry.startsWith('input:'))).toEqual([
			'input:deleteWordBackward:',
			'input:deleteWordBackward:',
			'input:deleteSoftLineBackward:',
		]);
	});

	it('stops at punctuation with alt, but not with ctrl+w', () => {
		const { press, state } = setup('cd src/input/editor.ts');
		press(alt('Backspace'));
		expect(state()).toEqual(['cd src/input/editor.', 20, 20]);
		press(alt('b'));
		expect(state()).toEqual(['cd src/input/editor.', 13, 13]);
		press(alt('f'), ctrl('w'));
		expect(state()).toEqual(['cd .', 3, 3]);
	});

	it('moves and extends by words', () => {
		const { input, press, state } = setup('one two three');
		press(alt('ArrowLeft'));
		expect(state()).toEqual(['one two three', 8, 8]);
		press({ key: 'ArrowLeft', ctrlKey: true, shiftKey: true });
		expect(state()).toEqual(['one two three', 4, 8]);
		expect(input.selectionDirection).toBe('backward');
	});

	it('extends with shift on ctrl and alt letter motions', () => {
		const { input, press, state } = setup('one two three');
		input.setSelectionRange(8, 8);
		press({ key: 'A', ctrlKey: true, shiftKey: true });
		expect(state()).toEqual(['one two three', 0, 8]);
		expect(input.selectionDirection).toBe('backward');
		input.setSelectionRange(4, 4);
		press({ key: 'F', altKey: true, shiftKey: true });
		expect(state()).toEqual(['one two three', 4, 7]);
		expect(input.selectionDirection).toBe('forward');
	});

	it('leaves ctrl+c and meta chords to the page', () => {
		const { press, state, log } = setup('abc');
		press(ctrl('c'), { key: 'a', metaKey: true });
		expect(state()).toEqual(['abc', 3, 3]);
		expect(log).toEqual([]);
	});

	it('lets a keydown listener override a binding', () => {
		const { input, press, state } = setup('hello');
		input.addEventListener('keydown', (event) => {
			const { key, ctrlKey } = event as KeyboardEvent;
			if (ctrlKey && key === 'a') {
				event.preventDefault();
				input.select();
			}
		});
		press(ctrl('a'));
		expect(state()).toEqual(['hello', 0, 5]);
	});
});
