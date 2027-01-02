import { describe, expect, it } from 'vitest';
import {
	createHTMLDocument,
	type HTMLButtonElement,
	type HTMLElement,
	HTMLFormElement,
	type HTMLInputElement,
	type HTMLOptionElement,
	type HTMLSelectElement,
	type HTMLTextAreaElement,
	type Node,
} from '../dom.ts';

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
	it.each(['input', 'textarea'])('preserves the dirty value flag when cloning <%s>', (tag) => {
		const document = createHTMLDocument(() => {});
		const control = document.createElement(tag) as HTMLInputElement | HTMLTextAreaElement;
		control.defaultValue = 'draft';
		const clean = control.cloneNode(true) as typeof control;
		expect(clean.value).toBe('draft');
		clean.defaultValue = 'updated';
		expect(clean.value).toBe('updated');

		control.value = 'edited';
		const dirty = control.cloneNode(true) as typeof control;
		dirty.defaultValue = 'updated';
		expect(dirty.value).toBe('edited');
	});
	it('preserves checkedness and its dirty flag when cloning a checkbox', () => {
		const document = createHTMLDocument(() => {});
		const box = document.createElement('input') as HTMLInputElement;
		box.type = 'checkbox';
		box.defaultChecked = true;
		const clean = box.cloneNode() as HTMLInputElement;
		expect([clean.checked, clean.matches(':checked')]).toEqual([true, true]);
		clean.removeAttribute('checked');
		expect([clean.checked, clean.matches(':checked')]).toEqual([false, false]);

		box.checked = false;
		const dirty = box.cloneNode() as HTMLInputElement;
		expect([dirty.checked, dirty.matches(':checked')]).toEqual([false, false]);
		dirty.removeAttribute('checked');
		dirty.setAttribute('checked', '');
		expect([dirty.checked, dirty.matches(':checked')]).toEqual([false, false]);
	});
	it('tracks checkedness apart from the checked attribute once it is set', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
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
	it("changes checkedness on click without calling an instance's own checked accessor", () => {
		const document = createHTMLDocument(() => {});
		const form = document.createElement('form');
		document.body!.append(form);
		const make = (type: string): { input: HTMLInputElement; sets: boolean[] } => {
			const input = document.createElement('input') as HTMLInputElement;
			input.type = type;
			input.name = 'group';
			form.append(input);
			// Wrap the accessor on the instance, as React does to track what the page itself set.
			const sets: boolean[] = [];
			const inherited = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'checked')!;
			Object.defineProperty(input, 'checked', {
				configurable: true,
				get() {
					return inherited.get!.call(this);
				},
				set(value: boolean) {
					sets.push(value);
					inherited.set!.call(this, value);
				},
			});
			return { input, sets };
		};

		const checkbox = make('checkbox');
		checkbox.input.click();
		expect(checkbox.input.checked).toBe(true);
		expect(checkbox.sets).toEqual([]);

		const first = make('radio');
		const second = make('radio');
		first.input.click();
		second.input.click();
		expect([first.input.checked, second.input.checked]).toEqual([false, true]);
		expect([...first.sets, ...second.sets]).toEqual([]);

		// A canceled click puts the old checkedness back, also without the accessor.
		second.input.addEventListener('click', (event) => event.preventDefault());
		first.input.addEventListener('click', (event) => event.preventDefault());
		first.input.click();
		expect([first.input.checked, second.input.checked]).toEqual([false, true]);
		expect([...first.sets, ...second.sets]).toEqual([]);
	});

	it('finds the form owner from an ancestor or the form attribute', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
		body.innerHTML =
			'<form id=a><input id=inner><select id=pick><option>x</option></select></form>' +
			'<form id=b></form><input id=outer form=b><input id=missing form=nope>';
		const [a, b] = [...body.querySelectorAll('form')];
		const control = (id: string): HTMLInputElement =>
			document.getElementById(id) as HTMLInputElement;
		expect(control('inner').form).toBe(a);
		expect(
			((control('pick') as never as HTMLSelectElement).options[0] as HTMLOptionElement).form,
		).toBe(a);
		expect(control('outer').form).toBe(b);
		expect(control('missing').form).toBeNull();
		expect(a).toBeInstanceOf(HTMLFormElement);
	});
	it('groups radio buttons by form owner', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
		body.innerHTML =
			'<form><input type=radio name=pick id=a checked></form>' +
			'<form><input type=radio name=pick id=b checked></form>' +
			'<input type=radio name=pick id=c>';
		const radio = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
		radio('c').checked = true;
		expect(['a', 'b', 'c'].map((id) => radio(id).checked)).toEqual([true, true, true]);
		radio('a').checked = false;
		radio('a').checked = true;
		expect(radio('b').checked).toBe(true);
	});
	it('keeps one checked radio button per group', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
		body.innerHTML =
			'<input type=radio name=a id=one checked><input type=radio name=a id=two checked>' +
			'<input type=radio name=b id=three checked>';
		const radio = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
		const checked = (): boolean[] => ['one', 'two', 'three'].map((id) => radio(id).checked);
		expect(checked()).toEqual([false, true, true]);
		// Renaming a checked radio into the group unchecks the rest.
		radio('three').name = 'a';
		expect(checked()).toEqual([false, false, true]);
		// So does appending a checked one.
		const extra = document.createElement('input') as HTMLInputElement;
		extra.type = 'radio';
		extra.name = 'a';
		extra.defaultChecked = true;
		body.appendChild(extra);
		expect([...checked(), extra.checked]).toEqual([false, false, false, true]);
		// Unchecked by the group, not by script, so the attribute still moves it.
		radio('one').removeAttribute('checked');
		radio('one').setAttribute('checked', '');
		expect([radio('one').checked, extra.checked]).toEqual([true, false]);
	});
	it('matches :checked from the user agent state, also for parsed options', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
		body.innerHTML =
			'<select><option id=x>x</option><option id=y selected>y</option></select>' +
			'<input type=checkbox id=box checked>';
		expect([...body.querySelectorAll(':checked')].map((element) => element.id)).toEqual([
			'y',
			'box',
		]);
		const box = document.getElementById('box') as HTMLInputElement;
		box.type = 'text';
		expect(box.matches(':checked')).toBe(false);
		box.type = 'checkbox';
		box.checked = false;
		expect(box.matches(':checked')).toBe(false);
	});
	it('resets owned controls unless the reset event is canceled', () => {
		const document = createHTMLDocument(() => {});
		const body = document.documentElement!.appendChild(
			document.createElement('body'),
		) as HTMLElement;
		body.innerHTML =
			'<form id=f><input id=text value=draft><input type=checkbox id=box checked>' +
			'<select id=pick><option>a</option><option selected>b</option></select></form>' +
			'<input id=outside form=f value=kept><input id=stray value=stray>';
		const form = document.getElementById('f') as HTMLFormElement;
		const input = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
		const select = document.getElementById('pick') as HTMLSelectElement;
		input('text').value = 'edited';
		input('box').checked = false;
		input('outside').value = 'edited';
		input('stray').value = 'edited';
		select.selectedIndex = 0;

		let cancel = true;
		const events: string[] = [];
		form.addEventListener('reset', (event) => {
			events.push(event.type);
			if (cancel) event.preventDefault();
		});
		form.reset();
		expect(input('text').value).toBe('edited');

		cancel = false;
		form.reset();
		expect(events).toEqual(['reset', 'reset']);
		expect(input('text').value).toBe('draft');
		expect([input('box').checked, input('box').matches(':checked')]).toEqual([true, true]);
		expect(input('outside').value).toBe('kept');
		expect(input('stray').value).toBe('edited');
		expect(select.selectedIndex).toBe(1);
		// Reset clears the dirty flags, so attributes move the state again.
		input('box').removeAttribute('checked');
		expect(input('box').checked).toBe(false);
	});
	it('ignores options in a disabled optgroup when picking the default option', () => {
		const document = createHTMLDocument(() => {});
		const select = document.createElement('select') as HTMLSelectElement;
		select.innerHTML =
			'<optgroup disabled><option value=a>A</option></optgroup><option value=b>B</option>';
		expect(select.value).toBe('b');
	});
	it('converts selectedIndex to an integer', () => {
		const document = createHTMLDocument(() => {});
		const select = document.createElement('select') as HTMLSelectElement;
		select.innerHTML = '<option>A</option><option>B</option>';
		select.selectedIndex = 1.5;
		expect(select.selectedIndex).toBe(1);
		select.selectedIndex = -1;
		expect(select.selectedIndex).toBe(-1);
	});
	it('does not grow a select past 100,000 options', () => {
		const document = createHTMLDocument(() => {});
		const select = document.createElement('select') as HTMLSelectElement;
		select.length = 2;
		select.length = 100_001;
		expect(select.length).toBe(2);
	});
	it('empties a boolean attribute that is set to true again', () => {
		const document = createHTMLDocument(() => {});
		const input = document.createElement('input') as HTMLInputElement;
		const option = document.createElement('option') as HTMLOptionElement;
		const select = document.createElement('select') as HTMLSelectElement;
		input.setAttribute('checked', 'yes');
		input.setAttribute('readonly', 'yes');
		option.setAttribute('selected', 'yes');
		select.setAttribute('multiple', 'yes');
		input.defaultChecked = true;
		input.readOnly = true;
		option.defaultSelected = true;
		select.multiple = true;
		expect([
			input.getAttribute('checked'),
			input.getAttribute('readonly'),
			option.getAttribute('selected'),
			select.getAttribute('multiple'),
		]).toEqual(['', '', '', '']);
	});
	it('keeps the picked control when a boolean attribute that is present is set again', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.innerHTML =
			'<input type=radio name=pick checked><input type=radio name=pick>' +
			'<select><option selected>A</option><option>B</option></select>';
		const [first, second, select] = div.childNodes as unknown as [
			HTMLInputElement,
			HTMLInputElement,
			HTMLSelectElement,
		];
		second.checked = true;
		first.defaultChecked = true;
		expect([first.checked, second.checked]).toEqual([false, true]);
		select.selectedIndex = 1;
		(select.options[0] as HTMLOptionElement).defaultSelected = true;
		expect(select.selectedIndex).toBe(1);
	});
	it('groups radios and resets forms in deeply nested trees', () => {
		const document = createHTMLDocument(() => {});
		const radio = () => {
			const input = document.createElement('input') as HTMLInputElement;
			input.setAttribute('type', 'radio');
			input.setAttribute('name', 'pick');
			input.setAttribute('checked', '');
			return input;
		};
		const form = document.createElement('form') as HTMLFormElement;
		const first = radio();
		form.appendChild(first);
		const top = document.createElement('div');
		let parent: Node = top;
		for (let depth = 1; depth < 20_000; depth++) {
			parent = parent.appendChild(document.createElement('div'));
		}
		const last = radio();
		parent.appendChild(last);
		form.appendChild(top);
		expect([first.checked, last.checked]).toEqual([false, true]);
		last.checked = false;
		form.reset();
		expect([first.checked, last.checked]).toEqual([false, true]);
	});
});
