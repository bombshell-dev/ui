import { describe, expect, test } from 'vitest';
import { apply, type EditorState, type Unit } from './editor.ts';

function caret(text: string, at = text.length): EditorState {
	return { text, anchor: at, focus: at };
}

function selection(text: string, [anchor, focus]: [number, number]): EditorState {
	return { text, anchor, focus };
}

const del = (unit: Unit, dir: -1 | 1) => ({ type: 'delete', unit, dir }) as const;
const move = (unit: Unit, dir: -1 | 1) => ({ type: 'move', unit, dir }) as const;
const extend = (unit: Unit, dir: -1 | 1) => ({ ...move(unit, dir), extend: true }) as const;

describe('insert', () => {
	test('splices at the caret', () => {
		expect(apply(caret('ad', 1), { type: 'insert', text: 'bc' })).toEqual(caret('abcd', 3));
	});

	test('replaces a selection', () => {
		expect(apply(selection('hello', [4, 1]), { type: 'insert', text: 'a' })).toEqual(
			caret('hao', 2),
		);
	});

	test('an empty insert at a caret returns the same state', () => {
		const state = caret('ab', 1);
		expect(apply(state, { type: 'insert', text: '' })).toBe(state);
	});
});

describe('delete', () => {
	test('removes whole grapheme clusters', () => {
		expect(apply(caret('a💥'), del('char', -1))).toEqual(caret('a'));
		expect(apply(caret('hi👩‍👩‍👦'), del('char', -1))).toEqual(caret('hi'));
		expect(apply(caret('aé'), del('char', -1))).toEqual(caret('a'));
		expect(apply(caret('👩‍👩‍👦x', 0), del('char', 1))).toEqual(caret('x', 0));
	});

	test('is a no-op at the edges', () => {
		const start = caret('abc', 0);
		expect(apply(start, del('char', -1))).toBe(start);
		const end = caret('abc');
		expect(apply(end, del('char', 1))).toBe(end);
	});

	test('deletes words like readline', () => {
		expect(apply(caret('hello world  '), del('word', -1))).toEqual(caret('hello '));
		expect(apply(caret('hello world', 8), del('word', -1))).toEqual(caret('hello rld', 6));
		expect(apply(caret('hello world', 5), del('word', 1))).toEqual(caret('hello', 5));
	});

	test('kills to either end of the line', () => {
		expect(apply(caret('hello world', 6), del('line', -1))).toEqual(caret('world', 0));
		expect(apply(caret('hello world', 5), del('line', 1))).toEqual(caret('hello'));
	});

	test('removes the selection whatever the unit', () => {
		for (const unit of ['char', 'word', 'line'] as const) {
			expect(apply(selection('hello', [1, 4]), del(unit, -1))).toEqual(caret('ho', 1));
		}
	});
});

describe('move', () => {
	test('steps over whole clusters and clamps at the edges', () => {
		expect(apply(caret('a👩‍👩‍👦b', 1), move('char', 1))).toEqual(caret('a👩‍👩‍👦b', 9));
		expect(apply(caret('a👩‍👩‍👦b', 9), move('char', -1))).toEqual(caret('a👩‍👩‍👦b', 1));
		const start = caret('abc', 0);
		expect(apply(start, move('char', -1))).toBe(start);
	});

	test('moves by words and to line edges', () => {
		expect(apply(caret('hello world'), move('word', -1))).toEqual(caret('hello world', 6));
		expect(apply(caret('hello world', 0), move('word', 1))).toEqual(caret('hello world', 5));
		expect(apply(caret('hello', 2), move('line', -1))).toEqual(caret('hello', 0));
		expect(apply(caret('hello', 2), move('line', 1))).toEqual(caret('hello', 5));
	});

	test('a character move collapses a selection to its edge', () => {
		expect(apply(selection('hello', [1, 4]), move('char', -1))).toEqual(caret('hello', 1));
		expect(apply(selection('hello', [4, 1]), move('char', 1))).toEqual(caret('hello', 4));
	});

	test('a word move starts from the selection edge', () => {
		expect(apply(selection('ab cd ef', [4, 7]), move('word', 1))).toEqual(caret('ab cd ef', 8));
		expect(apply(selection('ab cd ef', [4, 7]), move('word', -1))).toEqual(caret('ab cd ef', 3));
	});

	test('extending moves only the focus', () => {
		expect(apply(caret('hello', 2), extend('char', 1))).toEqual(selection('hello', [2, 3]));
		expect(apply(selection('hello', [2, 3]), extend('line', -1))).toEqual(
			selection('hello', [2, 0]),
		);
		expect(apply(caret('ab cd', 0), extend('word', 1))).toEqual(selection('ab cd', [0, 2]));
	});
});
