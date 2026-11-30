import { describe, expect, it } from 'vitest';
import { compile } from './css-select.ts';
import { createHTMLDocument, type HTMLElement } from './dom.ts';

describe('focus selectors', () => {
	it('distinguishes document focus from explicitly focusing the body', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;

		expect(document.activeElement).toBe(body);
		expect(document.querySelector(':focus')).toBeNull();
		expect(document.querySelector(':focus-visible')).toBeNull();
		expect(document.querySelector(':focus-within')).toBeNull();

		body.tabIndex = -1;
		body.focus();
		expect(document.querySelectorAll(':focus')).toEqual([body]);
		expect(document.querySelectorAll(':focus-visible')).toEqual([body]);
		expect(document.querySelectorAll(':focus-within')).toEqual([document.documentElement, body]);

		body.blur();
		expect(document.activeElement).toBe(body);
		expect(body.matches(':focus, :focus-visible, :focus-within')).toBe(false);
	});

	it('updates reused compound selectors when programmatic focus changes', () => {
		const document = createHTMLDocument(() => {});
		const container = document.createElement('section');
		const inside = document.createElement('button') as HTMLElement;
		const outside = document.createElement('button') as HTMLElement;
		document.body!.appendChild(container);
		container.appendChild(inside);
		document.body!.appendChild(outside);
		const descendant = compile('section:focus-within button');
		const child = compile('section:focus-within > button');
		const hasFocus = compile('section:has(:focus)');

		for (const focused of [inside, outside, inside]) {
			focused.focus();
			expect(document.querySelectorAll(':focus')).toEqual([focused]);
			expect(focused.matches(':focus:focus-visible:focus-within')).toBe(true);
			expect(container.matches(':focus')).toBe(false);
			expect(child(inside)).toBe(focused === inside);
			expect(hasFocus(container)).toBe(focused === inside);
			expect(descendant(inside)).toBe(focused === inside);
		}
	});

	it('clears focus selectors when an ancestor is removed and reinserted', () => {
		const document = createHTMLDocument(() => {});
		const container = document.createElement('section');
		const input = document.createElement('input') as HTMLElement;
		document.body!.appendChild(container);
		container.appendChild(input);
		input.focus();
		expect(container.matches(':focus-within')).toBe(true);

		container.remove();
		expect(input.matches(':focus, :focus-visible, :focus-within')).toBe(false);
		expect(container.matches(':focus-within')).toBe(false);
		expect(document.querySelector(':focus-within')).toBeNull();

		document.body!.appendChild(container);
		expect(input.matches(':focus, :focus-visible, :focus-within')).toBe(false);
		expect(container.matches(':focus-within')).toBe(false);
	});

	it('updates selectors synchronously during blur and focus handlers', () => {
		const document = createHTMLDocument(() => {});
		const container = document.createElement('section');
		const current = document.createElement('input') as HTMLElement;
		const pending = document.createElement('button') as HTMLElement;
		const outside = document.createElement('button') as HTMLElement;
		document.body!.appendChild(container);
		container.appendChild(current);
		container.appendChild(pending);
		document.body!.appendChild(outside);
		current.focus();
		const observed: boolean[] = [];
		current.addEventListener('blur', () => {
			observed.push(
				document.querySelector(':focus') === null && !container.matches(':focus-within'),
			);
		});
		pending.addEventListener('focus', () => {
			observed.push(pending.matches(':focus') && container.matches(':focus-within'));
		});
		outside.addEventListener('focus', () => {
			observed.push(outside.matches(':focus') && !container.matches(':focus-within'));
		});

		pending.focus();
		outside.focus();
		expect(observed).toEqual([true, true, true]);
		expect(document.querySelectorAll(':focus')).toEqual([outside]);
		expect(container.matches(':focus-within')).toBe(false);
		expect(pending.matches(':focus')).toBe(false);
		expect(outside.matches(':focus:focus-visible:focus-within')).toBe(true);
	});

	it('keeps focus state separate between documents', () => {
		const first = createHTMLDocument(() => {});
		const second = createHTMLDocument(() => {});
		const input = first.createElement('input') as HTMLElement;
		const other = second.createElement('input') as HTMLElement;
		first.body!.appendChild(input);
		second.body!.appendChild(other);
		input.focus();

		expect(second.querySelector(':focus-within')).toBeNull();
		other.focus();
		expect(first.querySelector(':focus')).toBe(input);
		expect(second.querySelector(':focus')).toBe(other);
		input.blur();
		expect(other.matches(':focus')).toBe(true);
	});
});

describe('Element.matches', () => {
	it('matches the element in context, including detached elements and :scope', () => {
		const document = createHTMLDocument(() => {});
		const container = document.createElement('section');
		const button = document.createElement('button');
		container.appendChild(button);

		expect(button.matches('section > button')).toBe(true);
		expect(button.matches(':scope')).toBe(true);
		expect(button.matches('section')).toBe(false);
		expect(container.matches(':scope > button')).toBe(false);
	});

	it('rejects missing arguments, invalid selectors, and functional focus pseudos', () => {
		const element = createHTMLDocument(() => {}).body!;
		// @ts-expect-error Missing required argument.
		expect(() => element.matches()).toThrow(TypeError);
		for (const selector of [
			'',
			'  ',
			'???',
			'> body',
			':focus()',
			':focus-visible()',
			':focus-within(x)',
		]) {
			expect(() => element.matches(selector)).toThrow(
				expect.objectContaining({ name: 'SyntaxError' }),
			);
		}
	});
});
