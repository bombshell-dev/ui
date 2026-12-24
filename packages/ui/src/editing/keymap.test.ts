import { describe, expect, test } from 'vitest';
import { type KeyStroke, resolve } from './keymap.ts';

function stroke(key: string, modifiers: Partial<KeyStroke> = {}): KeyStroke {
	return {
		key,
		ctrlKey: false,
		altKey: false,
		metaKey: false,
		shiftKey: false,
		isComposing: false,
		...modifiers,
	};
}

describe('insertion', () => {
	test('inserts any single grapheme, including spaces and multi-codepoint emoji', () => {
		for (const key of ['a', 'A', ' ', 'é', 'ж', '👍🏽', '🇺🇸', '👩‍💻']) {
			expect(resolve(stroke(key, { shiftKey: true }))).toEqual({ type: 'insert', text: key });
		}
	});

	test('ignores named keys and control characters', () => {
		for (const key of ['Enter', 'Tab', 'Escape', 'Unidentified', '\u0007', '']) {
			expect(resolve(stroke(key))).toBeUndefined();
		}
	});

	test('passes through composition and meta chords', () => {
		expect(resolve(stroke('a', { isComposing: true }))).toBeUndefined();
		expect(resolve(stroke('a', { metaKey: true }))).toBeUndefined();
		expect(resolve(stroke('a', { ctrlKey: true, altKey: true }))).toBeUndefined();
	});
});

describe('terminal bindings win over browser defaults', () => {
	test('ctrl+a moves to the line start instead of selecting all', () => {
		expect(resolve(stroke('a', { ctrlKey: true }))).toEqual({
			type: 'move',
			granularity: 'lineboundary',
			direction: 'backward',
		});
	});

	test('readline kill and delete chords', () => {
		const ctrl = (key: string): ReturnType<typeof resolve> =>
			resolve(stroke(key, { ctrlKey: true }));
		expect(ctrl('w')).toEqual({ type: 'delete', granularity: 'unixword', direction: 'backward' });
		expect(ctrl('u')).toEqual({
			type: 'delete',
			granularity: 'lineboundary',
			direction: 'backward',
		});
		expect(ctrl('k')).toEqual({
			type: 'delete',
			granularity: 'lineboundary',
			direction: 'forward',
		});
		expect(ctrl('d')).toEqual({ type: 'delete', granularity: 'character', direction: 'forward' });
		expect(ctrl('c')).toBeUndefined();
	});

	test('alt word chords', () => {
		const alt = (key: string): ReturnType<typeof resolve> => resolve(stroke(key, { altKey: true }));
		expect(alt('b')).toMatchObject({ type: 'move', granularity: 'word', direction: 'backward' });
		expect(alt('Backspace')).toEqual({
			type: 'delete',
			granularity: 'word',
			direction: 'backward',
		});
	});
});

describe('motion', () => {
	test('shift extends any motion', () => {
		expect(resolve(stroke('ArrowLeft', { shiftKey: true }))).toMatchObject({
			type: 'extend',
			granularity: 'character',
		});
		expect(resolve(stroke('End', { shiftKey: true }))).toMatchObject({
			granularity: 'lineboundary',
			direction: 'forward',
			type: 'extend',
		});
		expect(resolve(stroke('ArrowRight', { altKey: true, shiftKey: true }))).toMatchObject({
			granularity: 'word',
			direction: 'forward',
			type: 'extend',
		});
	});

	test('shift extends ctrl and alt letter motions', () => {
		expect(resolve(stroke('A', { ctrlKey: true, shiftKey: true }))).toMatchObject({
			granularity: 'lineboundary',
			direction: 'backward',
			type: 'extend',
		});
		expect(resolve(stroke('B', { altKey: true, shiftKey: true }))).toMatchObject({
			granularity: 'word',
			direction: 'backward',
			type: 'extend',
		});
	});

	test('shift leaves ctrl and alt edits alone', () => {
		expect(resolve(stroke('W', { ctrlKey: true, shiftKey: true }))).toEqual(
			resolve(stroke('w', { ctrlKey: true })),
		);
		expect(resolve(stroke('Backspace', { altKey: true, shiftKey: true }))).toEqual(
			resolve(stroke('Backspace', { altKey: true })),
		);
	});

	test('caps lock alone does not extend', () => {
		expect(resolve(stroke('A', { ctrlKey: true }))).toMatchObject({ type: 'move' });
	});

	test('vertical arrows jump to the line edges', () => {
		expect(resolve(stroke('ArrowUp'))).toMatchObject({
			granularity: 'lineboundary',
			direction: 'backward',
		});
		expect(resolve(stroke('ArrowDown'))).toMatchObject({
			granularity: 'lineboundary',
			direction: 'forward',
		});
	});
});

describe('robustness', () => {
	test('ignores key names that collide with Object.prototype', () => {
		for (const key of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty']) {
			expect(resolve(stroke(key))).toBeUndefined();
			expect(resolve(stroke(key, { ctrlKey: true }))).toBeUndefined();
			expect(resolve(stroke(key, { altKey: true }))).toBeUndefined();
		}
	});

	test('alt bindings ignore letter case, like ctrl bindings', () => {
		expect(resolve(stroke('B', { altKey: true }))).toEqual(resolve(stroke('b', { altKey: true })));
		expect(resolve(stroke('D', { altKey: true }))).toEqual(resolve(stroke('d', { altKey: true })));
	});
});
