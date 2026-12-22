import { describe, expect, it } from 'vitest';
import {
	createHTMLDocument,
	type HTMLButtonElement,
	type HTMLInputElement,
	type HTMLSelectElement,
} from './dom.ts';

describe('form control state', () => {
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
});
