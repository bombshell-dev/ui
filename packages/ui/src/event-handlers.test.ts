/* oxlint-disable unicorn/prefer-add-event-listener -- these tests cover the on* properties themselves. */
import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, type HTMLButtonElement } from './dom.ts';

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
});
