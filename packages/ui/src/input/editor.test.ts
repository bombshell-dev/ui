import { describe, expect, test } from 'vitest';
import { apply, type Direction, type EditorState, type Granularity, textUpdate } from './editor.ts';

function caret(text: string, at = text.length): EditorState {
	return { text, anchor: at, focus: at };
}

function selection(text: string, [anchor, focus]: [number, number]): EditorState {
	return { text, anchor, focus };
}

const del = (granularity: Granularity, direction: Direction) =>
	({ type: 'delete', granularity, direction }) as const;
const move = (granularity: Granularity, direction: Direction) =>
	({ type: 'move', granularity, direction }) as const;
const extend = (granularity: Granularity, direction: Direction) =>
	({ type: 'extend', granularity, direction }) as const;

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
		expect(apply(caret('a💥'), del('character', 'backward'))).toEqual(caret('a'));
		expect(apply(caret('hi👩‍👩‍👦'), del('character', 'backward'))).toEqual(caret('hi'));
		expect(apply(caret('aé'), del('character', 'backward'))).toEqual(caret('a'));
		expect(apply(caret('👩‍👩‍👦x', 0), del('character', 'forward'))).toEqual(caret('x', 0));
	});

	test('is a no-op at the edges', () => {
		const start = caret('abc', 0);
		expect(apply(start, del('character', 'backward'))).toBe(start);
		const end = caret('abc');
		expect(apply(end, del('character', 'forward'))).toBe(end);
	});

	test('deletes words like readline', () => {
		expect(apply(caret('hello world  '), del('word', 'backward'))).toEqual(caret('hello '));
		expect(apply(caret('hello world', 8), del('word', 'backward'))).toEqual(caret('hello rld', 6));
		expect(apply(caret('hello world', 5), del('word', 'forward'))).toEqual(caret('hello', 5));
	});

	test('deletes words without splitting a grapheme cluster', () => {
		// A space carrying a combining acute is one visible cluster, and not a blank.
		const text = 'xy ab \u0301cd';
		expect(apply(caret(text), del('unixword', 'backward'))).toEqual(caret('xy ', 3));
		expect(apply(caret(text, 2), del('unixword', 'forward'))).toEqual(caret('xy', 2));
		expect(apply(caret(text), del('word', 'backward'))).toEqual(caret('xy ab \u0301', 7));
	});

	test('ends words at punctuation, but unix words only at blanks', () => {
		const path = 'cd src/input/editor.ts';
		expect(apply(caret(path), del('word', 'backward'))).toEqual(caret('cd src/input/editor.'));
		expect(apply(caret(path), del('unixword', 'backward'))).toEqual(caret('cd '));
		expect(apply(caret(path, 2), del('word', 'forward'))).toEqual(caret('cd/input/editor.ts', 2));
		expect(apply(caret(path, 20), move('word', 'backward'))).toEqual(caret(path, 13));
		expect(apply(caret(path, 6), move('word', 'forward'))).toEqual(caret(path, 12));
		expect(apply(caret('foo_bar'), del('word', 'backward'))).toEqual(caret('foo_'));
	});

	test('kills to either end of the line', () => {
		expect(apply(caret('hello world', 6), del('lineboundary', 'backward'))).toEqual(
			caret('world', 0),
		);
		expect(apply(caret('hello world', 5), del('lineboundary', 'forward'))).toEqual(caret('hello'));
	});

	test('removes the selection whatever the granularity', () => {
		for (const granularity of ['character', 'word', 'unixword', 'lineboundary'] as const) {
			expect(apply(selection('hello', [1, 4]), del(granularity, 'backward'))).toEqual(
				caret('ho', 1),
			);
		}
	});
});

describe('move', () => {
	test('steps over whole clusters and clamps at the edges', () => {
		expect(apply(caret('a👩‍👩‍👦b', 1), move('character', 'forward'))).toEqual(caret('a👩‍👩‍👦b', 9));
		expect(apply(caret('a👩‍👩‍👦b', 9), move('character', 'backward'))).toEqual(caret('a👩‍👩‍👦b', 1));
		const start = caret('abc', 0);
		expect(apply(start, move('character', 'backward'))).toBe(start);
	});

	test('moves by words and to line edges', () => {
		expect(apply(caret('hello world'), move('word', 'backward'))).toEqual(caret('hello world', 6));
		expect(apply(caret('hello world', 0), move('word', 'forward'))).toEqual(
			caret('hello world', 5),
		);
		expect(apply(caret('hello', 2), move('lineboundary', 'backward'))).toEqual(caret('hello', 0));
		expect(apply(caret('hello', 2), move('lineboundary', 'forward'))).toEqual(caret('hello', 5));
	});

	test('moves by words without landing inside a grapheme cluster', () => {
		expect(apply(caret('xy ab \u0301cd'), move('word', 'backward'))).toEqual(
			caret('xy ab \u0301cd', 7),
		);
		expect(apply(caret('xy ab \u0301cd', 3), move('word', 'forward'))).toEqual(
			caret('xy ab \u0301cd', 5),
		);
	});

	test('a character move collapses a selection to its edge', () => {
		expect(apply(selection('hello', [1, 4]), move('character', 'backward'))).toEqual(
			caret('hello', 1),
		);
		expect(apply(selection('hello', [4, 1]), move('character', 'forward'))).toEqual(
			caret('hello', 4),
		);
	});

	test('a word move starts from the selection edge', () => {
		expect(apply(selection('ab cd ef', [4, 7]), move('word', 'forward'))).toEqual(
			caret('ab cd ef', 8),
		);
		expect(apply(selection('ab cd ef', [4, 7]), move('word', 'backward'))).toEqual(
			caret('ab cd ef', 3),
		);
	});

	test('extending moves only the focus', () => {
		expect(apply(caret('hello', 2), extend('character', 'forward'))).toEqual(
			selection('hello', [2, 3]),
		);
		expect(apply(selection('hello', [2, 3]), extend('lineboundary', 'backward'))).toEqual(
			selection('hello', [2, 0]),
		);
		expect(apply(caret('ab cd', 0), extend('word', 'forward'))).toEqual(selection('ab cd', [0, 2]));
	});
});

describe('textUpdate', () => {
	test('describes the replaced range like EditContext.updateText()', () => {
		expect(textUpdate(caret('a👍🏽b', 5), del('character', 'backward'))).toEqual({
			rangeStart: 1,
			rangeEnd: 5,
			text: '',
		});
		expect(textUpdate(selection('hello', [4, 1]), { type: 'insert', text: 'a' })).toEqual({
			rangeStart: 1,
			rangeEnd: 4,
			text: 'a',
		});
	});

	test('is undefined when the edit changes nothing', () => {
		expect(textUpdate(caret('abc', 0), del('word', 'backward'))).toBeUndefined();
		expect(textUpdate(caret('abc', 1), { type: 'insert', text: '' })).toBeUndefined();
	});
});
