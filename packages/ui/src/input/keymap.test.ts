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
			unit: 'line',
			dir: -1,
			extend: false,
		});
	});

	test('readline kill and delete chords', () => {
		const ctrl = (key: string): ReturnType<typeof resolve> =>
			resolve(stroke(key, { ctrlKey: true }));
		expect(ctrl('w')).toEqual({ type: 'delete', unit: 'word', dir: -1 });
		expect(ctrl('u')).toEqual({ type: 'delete', unit: 'line', dir: -1 });
		expect(ctrl('k')).toEqual({ type: 'delete', unit: 'line', dir: 1 });
		expect(ctrl('d')).toEqual({ type: 'delete', unit: 'char', dir: 1 });
		expect(ctrl('c')).toBeUndefined();
	});

	test('alt word chords', () => {
		const alt = (key: string): ReturnType<typeof resolve> => resolve(stroke(key, { altKey: true }));
		expect(alt('b')).toMatchObject({ type: 'move', unit: 'word', dir: -1 });
		expect(alt('Backspace')).toEqual({ type: 'delete', unit: 'word', dir: -1 });
	});
});

describe('motion', () => {
	test('shift extends any motion', () => {
		expect(resolve(stroke('ArrowLeft', { shiftKey: true }))).toMatchObject({
			unit: 'char',
			extend: true,
		});
		expect(resolve(stroke('End', { shiftKey: true }))).toMatchObject({
			unit: 'line',
			dir: 1,
			extend: true,
		});
		expect(resolve(stroke('ArrowRight', { altKey: true, shiftKey: true }))).toMatchObject({
			unit: 'word',
			dir: 1,
			extend: true,
		});
	});

	test('vertical arrows jump to the line edges', () => {
		expect(resolve(stroke('ArrowUp'))).toMatchObject({ unit: 'line', dir: -1 });
		expect(resolve(stroke('ArrowDown'))).toMatchObject({ unit: 'line', dir: 1 });
	});
});
