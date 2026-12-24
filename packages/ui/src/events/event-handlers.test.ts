/* oxlint-disable unicorn/prefer-add-event-listener -- these tests cover the on* properties themselves. */
import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, type HTMLButtonElement } from '../dom.ts';

describe('on* event handler properties', () => {
	it('call the current handler once registered', () => {
		const document = createHTMLDocument(() => {});
		const button = document.createElement('button') as HTMLButtonElement;
		expect('oninput' in document).toBe(true);
		expect(button.onclick).toBeNull();
		const first = vi.fn();
		const second = vi.fn(() => false);
		button.onclick = first;
		button.onclick = second;
		const event = new Event('click', { cancelable: true });
		button.dispatchEvent(event);
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
		expect(event.defaultPrevented).toBe(true);
		button.onclick = null;
		button.dispatchEvent(new Event('click'));
		expect(second).toHaveBeenCalledOnce();
	});

	it('run a handler set after null or undefined', () => {
		const document = createHTMLDocument(() => {});
		const button = document.createElement('button') as HTMLButtonElement;
		const handler = vi.fn();
		button.onclick = null;
		button.onclick = handler;
		button.dispatchEvent(new Event('click'));
		expect(handler).toHaveBeenCalledOnce();
		(button as unknown as { onclick: undefined }).onclick = undefined;
		expect(button.onclick).toBeNull();
		button.onclick = handler;
		button.dispatchEvent(new Event('click'));
		expect(handler).toHaveBeenCalledTimes(2);
	});

	it('take a new place among listeners once reset by null', () => {
		const document = createHTMLDocument(() => {});
		const button = document.createElement('button') as HTMLButtonElement;
		const order: string[] = [];
		button.onclick = () => order.push('handler');
		button.addEventListener('click', () => order.push('listener'));
		button.onclick = () => order.push('reassigned');
		button.dispatchEvent(new Event('click'));
		button.onclick = null;
		button.onclick = () => order.push('reset');
		button.dispatchEvent(new Event('click'));
		expect(order).toEqual(['reassigned', 'listener', 'listener', 'reset']);
	});
});
