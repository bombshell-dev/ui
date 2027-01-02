import { beforeEach, describe, expect, it } from 'vitest';
import { createHTMLDocument, type Element } from '../../dom.ts';

describe('className and classList', () => {
	let div: Element;

	beforeEach(() => {
		const document = createHTMLDocument(() => {});
		div = document.createElement('div');
	});

	it('reflects class as className', () => {
		div.className = 'task done';
		expect(div.getAttributeNS(null, 'class')).toBe('task done');
		expect(div.matches('.done')).toBe(true);
	});

	it('edits the class attribute through classList', () => {
		div.classList.add('task', 'done');
		expect(div.className).toBe('task done');
		expect(div.classList.toggle('done')).toBe(false);
		expect([...div.classList]).toEqual(['task']);
		expect(div.classList[0]).toBe('task');
	});

	it('updates indexed properties when the class attribute changes', () => {
		const tokens = div.classList;
		div.className = 'task task done';
		expect(tokens[0]).toBe('task');
		expect(1 in tokens).toBe(true);
		expect(Object.keys(tokens)).toEqual(['0', '1']);
		expect(Object.getOwnPropertyDescriptor(tokens, '1')).toEqual({
			value: 'done',
			writable: false,
			enumerable: true,
			configurable: true,
		});

		div.className = 'done';
		expect(tokens[0]).toBe('done');
		expect(tokens[1]).toBeUndefined();
		expect(tokens.item(1)).toBeNull();
		expect(1 in tokens).toBe(false);
		expect(Object.getOwnPropertyDescriptor(tokens, '1')).toBeUndefined();
		expect(Object.keys(tokens)).toEqual(['0']);
	});

	it('keeps token indices read-only and classList extensible', () => {
		const tokens = div.classList;
		tokens.add('task');
		for (const key of ['0', '1']) {
			expect(Reflect.set(tokens, key, 'other')).toBe(false);
			expect(Reflect.defineProperty(tokens, key, { value: 'other' })).toBe(false);
		}
		expect(Reflect.deleteProperty(tokens, '1')).toBe(true);
		expect(Reflect.deleteProperty(tokens, '0')).toBe(false);
		expect(Reflect.preventExtensions(tokens)).toBe(false);
		expect(Object.keys(tokens)).toEqual(['0']);
		expect([...tokens]).toEqual(['task']);
		tokens.add('done');
		expect(Object.keys(tokens)).toEqual(['0', '1']);
	});

	it('preserves ordinary properties and symbols', () => {
		const tokens = div.classList;
		for (const key of ['01', Symbol()]) {
			expect(Reflect.set(tokens, key, 42)).toBe(true);
			expect(Reflect.get(tokens, key)).toBe(42);
			expect(Reflect.ownKeys(tokens)).toContain(key);
			expect(Reflect.deleteProperty(tokens, key)).toBe(true);
			expect(key in tokens).toBe(false);
		}
	});
});
