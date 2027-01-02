import { beforeEach, describe, expect, it } from 'vitest';
import { createHTMLDocument, type Element, type HTMLSelectElement } from '../dom.ts';

describe('HTMLCollection', () => {
	let parent: Element;

	beforeEach(() => {
		const document = createHTMLDocument(() => {});
		parent = document.createElement('div');
	});

	it('updates indexed properties as children are added and removed', () => {
		const children = parent.children;
		parent.innerHTML = '<a></a><b></b>';
		const first = parent.firstElementChild!;
		const second = parent.lastElementChild!;
		expect(children[0]).toBe(first);
		expect(1 in children).toBe(true);
		expect(Object.keys(children)).toEqual(['0', '1']);
		expect(Object.getOwnPropertyDescriptor(children, '1')).toEqual({
			value: second,
			writable: false,
			enumerable: true,
			configurable: true,
		});

		first.remove();
		expect(children[0]).toBe(second);
		expect(children[1]).toBeUndefined();
		expect(children.item(1)).toBeNull();
		expect(1 in children).toBe(false);
		expect(Object.getOwnPropertyDescriptor(children, '1')).toBeUndefined();
		expect(Object.keys(children)).toEqual(['0']);
	});

	it('keeps child indices read-only and the collection extensible', () => {
		parent.innerHTML = '<span></span>';
		const children = parent.children;
		for (const key of ['0', '1']) {
			expect(Reflect.set(children, key, parent)).toBe(false);
			expect(Reflect.defineProperty(children, key, { value: parent })).toBe(false);
		}
		expect(Reflect.deleteProperty(children, '1')).toBe(true);
		expect(Reflect.deleteProperty(children, '0')).toBe(false);
		expect(Reflect.preventExtensions(children)).toBe(false);
		expect(Object.keys(children)).toEqual(['0']);
		expect([...children]).toEqual([parent.firstElementChild]);
		parent.replaceChildren();
		expect(Object.keys(children)).toEqual([]);
	});

	it('preserves ordinary properties and symbols', () => {
		const children = parent.children;
		for (const key of ['01', Symbol()]) {
			expect(Reflect.set(children, key, 42)).toBe(true);
			expect(Reflect.get(children, key)).toBe(42);
			expect(Reflect.ownKeys(children)).toContain(key);
			expect(Reflect.deleteProperty(children, key)).toBe(true);
			expect(key in children).toBe(false);
		}
	});

	it('looks up elements by ID or name without shadowing properties or indices', () => {
		const children = parent.children;
		parent.innerHTML =
			'<input id="field" name="alias"><div id="item"></div><div id="length"></div>';
		expect(Reflect.get(children, 'field')).toBe(children[0]);
		expect(Reflect.get(children, 'alias')).toBe(children[0]);
		expect(children.item(1)).toBe(children.namedItem('item'));
		expect(children.length).toBe(3);
		children[0]!.id = '9';
		expect(Reflect.get(children, 'field')).toBeUndefined();
		expect(children[9]).toBeUndefined();
		expect(children.namedItem('9')).toBe(children[0]);
	});
});

it('supports methods and writable length on HTMLOptionsCollection', () => {
	const document = createHTMLDocument(() => {});
	const select = document.createElement('select') as HTMLSelectElement;
	const options = select.options;
	options.length = 2;
	expect(options.length).toBe(2);
	expect(options.item(1)).toBe(select.children[1]);
	options.remove(0);
	expect(options.length).toBe(1);
	options.length = 0;
	expect(select.length).toBe(0);
});
