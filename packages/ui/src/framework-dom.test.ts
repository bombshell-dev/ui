import { describe, expect, it, vi } from 'vitest';
import {
	createHTMLDocument,
	HTMLAudioElement,
	type HTMLButtonElement,
	HTMLMediaElement,
	SVGElement,
	type HTMLInputElement,
	type HTMLSelectElement,
} from './dom.ts';
import { MutationObserver, type MutationRecord } from './mutation-observer.ts';

// Members React, Vue, Solid, and Svelte reach for that sit outside the WPT files we run.
/* oxlint-disable unicorn/prefer-add-event-listener -- these tests cover the on* properties themselves. */
describe('DOM members frameworks use', () => {
	it('has on* event handler properties that call the current handler once registered', () => {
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

	it('has an empty selection', () => {
		const document = createHTMLDocument(() => {});
		const selection = document.getSelection()!;
		expect(selection).toBe(document.getSelection());
		expect(selection.rangeCount).toBe(0);
		expect(selection.anchorNode).toBeNull();
	});

	it('reflects name on form controls', () => {
		const document = createHTMLDocument(() => {});
		const input = document.createElement('input') as HTMLInputElement;
		input.name = 'draft';
		expect(input.getAttribute('name')).toBe('draft');
		const button = document.createElement('button') as HTMLButtonElement;
		button.value = 'all';
		expect(button.getAttribute('value')).toBe('all');
	});

	it('controls a select through value and options', () => {
		const document = createHTMLDocument(() => {});
		const select = document.createElement('select') as HTMLSelectElement;
		select.innerHTML = '<option value=a>A</option><option value=b>B</option>';
		expect(select.value).toBe('a');
		select.value = 'b';
		expect(select.selectedIndex).toBe(1);
		expect(
			[...select.options].map((option) => (option as never as { selected: boolean }).selected),
		).toEqual([false, true]);
	});

	it('reflects class as className', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.className = 'task done';
		expect(div.getAttributeNS(null, 'class')).toBe('task done');
		expect(div.matches('.done')).toBe(true);
	});

	it('tracks checkedness apart from the checked attribute once it is set', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(document.createElement('body'));
		const [a, b] = ['a', 'b'].map((value) => {
			const input = body.appendChild(document.createElement('input')) as HTMLInputElement;
			input.setAttributeNS(null, 'type', 'radio');
			input.setAttributeNS(null, 'name', 'pick');
			input.setAttributeNS(null, 'value', value);
			return input;
		}) as [HTMLInputElement, HTMLInputElement];
		a.setAttributeNS(null, 'checked', '');
		expect([a.checked, a.defaultChecked, a.matches(':checked')]).toEqual([true, true, true]);
		b.checked = true;
		expect([a.checked, b.checked]).toEqual([false, true]);
		expect(b.matches(':checked')).toBe(true);
		// Dirty now, so the attribute no longer moves it.
		b.removeAttributeNS(null, 'checked');
		b.toggleAttribute('checked', false);
		expect(b.checked).toBe(true);
	});

	it('creates SVG and media elements with their interfaces', () => {
		const document = createHTMLDocument(() => {});
		expect(document.createElementNS('http://www.w3.org/2000/svg', 'svg')).toBeInstanceOf(
			SVGElement,
		);
		const audio = document.createElement('audio');
		expect(audio).toBeInstanceOf(HTMLAudioElement);
		expect(audio).toBeInstanceOf(HTMLMediaElement);
	});

	it('iterates attributes', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.setAttribute('id', 'x');
		expect([...div.attributes].map((attr) => attr.name)).toEqual(['id']);
	});

	it('observes child list changes', async () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		const records = await new Promise<MutationRecord[]>((resolve) => {
			new MutationObserver(resolve).observe(div, { childList: true });
			div.append('x');
		});
		expect(records[0]!.addedNodes).toHaveLength(1);
	});
});
