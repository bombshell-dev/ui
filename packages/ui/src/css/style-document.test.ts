import { describe, expect, it } from 'vitest';
import {
	createHTMLDocument,
	type Element,
	type HTMLDocument,
	type HTMLElement,
	type HTMLInputElement,
	setInputModality,
	type Text,
} from '../dom.ts';
import { getUserAgentStates } from '../dom/element-state.ts';
import { computedStyle } from './style-document.ts';

const names = (elements: Iterable<Element>): string[] =>
	[...elements].map((element) => element.localName);

const setup = (): { document: HTMLDocument; main: Element; button: Element } => {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = '<main><p class="a">one</p><p>two</p></main><button>go</button>';
	// The first query copies the tree. Every later change is written through.
	expect(document.querySelectorAll('p')).toHaveLength(2);
	return {
		document,
		main: document.querySelector('main')!,
		button: document.querySelector('button')!,
	};
};

describe('selectors', () => {
	it('follow tree changes after the first query', () => {
		const { document, main } = setup();
		const added = document.createElement('p');
		main.append(added);
		expect(document.querySelectorAll('main > p')).toEqual([...main.children]);
		main.firstElementChild!.remove();
		expect(document.querySelector('p')!.textContent).toBe('two');
		main.insertBefore(added, main.firstChild);
		expect(document.querySelector('p:first-child')).toBe(added);
	});

	it('keep the style attribute as written and every declaration when script changes element.style', () => {
		const { document } = setup();
		document.body!.innerHTML = '<div style="color:red; display: none">a</div>';
		const div = document.querySelector('div')!;
		expect(document.querySelector('[style="color:red; display: none"]')).toBe(div);
		expect(computedStyle(div).getPropertyValue('display')).toBe('none');
		div.style.paddingLeft = '1px';
		expect(computedStyle(div).getPropertyValue('display')).toBe('none');
		expect(computedStyle(div).getPropertyValue('padding-left')).toBe('1px');
		div.style.display = '';
		expect(computedStyle(div).getPropertyValue('display')).not.toBe('none');
		expect(computedStyle(div).getPropertyValue('color')).toBe('red');
		div.setAttribute('style', 'display: none; color: blue');
		expect(computedStyle(div).getPropertyValue('display')).toBe('none');
		div.removeAttribute('style');
		expect(document.querySelector('[style]')).toBe(null);
		expect(computedStyle(div).getPropertyValue('display')).not.toBe('none');
	});

	it('follow attribute and text changes', () => {
		const { document, main } = setup();
		const [first, second] = main.children;
		second!.setAttribute('class', 'a');
		first!.removeAttribute('class');
		expect(document.querySelectorAll('.a')).toEqual([second]);
		second!.getAttributeNode('class')!.value = 'b';
		expect(document.querySelector('.b')).toBe(second);
		(first!.firstChild as Text).data = '';
		expect(first!.matches(':empty')).toBe(true);
	});

	it('follow hover and focus', () => {
		const { document, main, button } = setup();
		getUserAgentStates(main).add('hover');
		expect(names(document.querySelectorAll(':hover'))).toEqual(['main']);
		(button as HTMLElement).focus();
		expect(button.matches(':focus')).toBe(true);
		expect(button.matches(':focus-visible')).toBe(true);
		expect(names(document.querySelectorAll(':focus-within'))).toEqual(['html', 'body', 'button']);
		(button as HTMLElement).blur();
		expect(names(document.querySelectorAll(':focus-within'))).toEqual([]);
	});

	it('clear focus-within from old ancestors when the focused element is removed', () => {
		const { document, main, button } = setup();
		const wrapper = document.createElement('div');
		wrapper.append(button);
		main.append(wrapper);
		(button as HTMLElement).focus();
		expect(names(document.querySelectorAll(':focus-within'))).toEqual([
			'html',
			'body',
			'main',
			'div',
			'button',
		]);
		wrapper.remove();
		expect(names(document.querySelectorAll(':focus-within'))).toEqual([]);
	});

	it('follow focus indication rather than focus', () => {
		const { document, button } = setup();
		document.body!.append(document.createElement('input'));
		const input = document.querySelector('input') as HTMLInputElement;
		// After a pointer interaction, only elements that take typed text indicate focus.
		setInputModality(document, 'pointer');
		(button as HTMLElement).focus();
		expect(button.matches(':focus')).toBe(true);
		expect(document.querySelector(':focus-visible')).toBe(null);
		input.focus();
		expect(document.querySelector(':focus-visible')).toBe(input);
		for (const type of ['email', 'number']) {
			input.type = type;
			(button as HTMLElement).focus();
			input.focus();
			expect(document.querySelector(':focus-visible')).toBe(input);
		}
		input.type = 'checkbox';
		(button as HTMLElement).focus();
		input.focus();
		expect(document.querySelector(':focus-visible')).toBe(null);
		(button as HTMLElement).focus();
		expect(document.querySelector(':focus-visible')).toBe(null);
		// The keyboard indicates the focus already in place.
		setInputModality(document, 'keyboard');
		expect(document.querySelector(':focus-visible')).toBe(button);
		(button as HTMLElement).blur();
		expect(document.querySelector(':focus-visible')).toBe(null);
	});

	it('follow checkedness rather than the checked attribute', () => {
		const { document } = setup();
		document.body!.innerHTML =
			'<input type="checkbox" checked><select><option>a</option><option>b</option></select>';
		const input = document.querySelector('input') as HTMLInputElement;
		expect(input.matches(':checked')).toBe(true);
		input.checked = false;
		expect(input.matches(':checked')).toBe(false);
		expect(input.hasAttribute('checked')).toBe(true);
		expect(names(document.querySelectorAll('option:checked'))).toEqual(['option']);
		expect(document.querySelector('option:checked')!.textContent).toBe('a');
	});

	it('match detached trees and fragments', () => {
		const { document } = setup();
		const section = document.createElement('section');
		section.innerHTML = '<i></i>';
		expect(section.querySelector(':scope > i')).toBe(section.firstChild);
		const fragment = document.createDocumentFragment();
		fragment.append(document.createElement('b'));
		expect(fragment.querySelectorAll('b')).toEqual([fragment.firstChild]);
	});

	it('follow nodes adopted into another document', () => {
		const { document, main } = setup();
		const other = createHTMLDocument(() => {});
		expect(other.querySelector('main')).toBeNull();
		other.body!.append(main);
		expect(document.querySelector('main')).toBeNull();
		expect(other.querySelector('main > p.a')).toBe(main.firstElementChild);
		document.body!.append(main);
		expect(other.querySelector('main')).toBeNull();
		expect(document.querySelector('main > p.a')).toBe(main.firstElementChild);
	});

	it('throws a SyntaxError for an invalid selector', () => {
		const { document } = setup();
		expect(() => document.querySelector('p[')).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
		expect(() => document.body!.matches('')).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
	});
});
