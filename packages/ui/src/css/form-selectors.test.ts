import { describe, expect, it } from 'vitest';
import {
	createHTMLDocument,
	type HTMLDocument,
	type HTMLFormElement,
	type HTMLInputElement,
	type HTMLTextAreaElement,
} from '../dom.ts';

const setup = (): {
	document: HTMLDocument;
	input: HTMLInputElement;
	textarea: HTMLTextAreaElement;
	form: HTMLFormElement;
} => {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML =
		'<form><input placeholder="name"><textarea placeholder="notes"></textarea></form>';
	return {
		document,
		input: document.querySelector('input') as HTMLInputElement,
		textarea: document.querySelector('textarea') as HTMLTextAreaElement,
		form: document.querySelector('form') as HTMLFormElement,
	};
};

const shown = (element: { matches(selector: string): boolean }): boolean =>
	element.matches(':placeholder-shown');

describe(':placeholder-shown', () => {
	it('follows the current value of a text field, not its value attribute', () => {
		const { input } = setup();
		expect(shown(input)).toBe(true);

		input.value = 'ada';
		expect(shown(input)).toBe(false);
		expect(input.hasAttribute('value')).toBe(false);
		input.value = '';
		expect(shown(input)).toBe(true);
	});

	it('follows text inserted and replaced in place', () => {
		const { input } = setup();
		input.setRangeText('ada');
		expect(shown(input)).toBe(false);
		input.setRangeText('', 0, 3);
		expect(shown(input)).toBe(true);
	});

	it('follows a textarea’s value, not its text', () => {
		const { textarea } = setup();
		expect(shown(textarea)).toBe(true);
		textarea.value = 'remember';
		expect(shown(textarea)).toBe(false);
		textarea.value = '';
		expect(shown(textarea)).toBe(true);
	});

	it('goes back to the default value on reset', () => {
		const { input, textarea, form } = setup();
		input.setAttribute('value', 'default');
		input.value = '';
		textarea.value = 'typed';
		expect([shown(input), shown(textarea)]).toEqual([true, false]);

		form.reset();
		expect([shown(input), shown(textarea)]).toEqual([false, true]);
		// Until the value is dirty again, it follows the attribute.
		input.setAttribute('value', '');
		expect(shown(input)).toBe(true);
	});

	it('keeps a value set before the control was first matched', () => {
		const document = createHTMLDocument(() => {});
		const input = document.createElement('input') as HTMLInputElement;
		input.setAttribute('placeholder', 'name');
		input.value = 'ada';
		document.body!.append(input);
		expect(shown(input)).toBe(false);
	});

	it('keeps the value when the control moves or is cloned', () => {
		const { document, input } = setup();
		input.value = 'ada';
		expect(shown(input)).toBe(false);
		document.body!.append(input);
		expect(shown(input)).toBe(false);

		const copy = input.cloneNode() as HTMLInputElement;
		document.body!.append(copy);
		expect(copy.value).toBe('ada');
		expect(shown(copy)).toBe(false);
	});
});

describe('selectors that read the current value', () => {
	it('match :valid and :invalid on the value, not the value attribute', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = '<input required><input type="email">';
		const [required, email] = [...document.querySelectorAll('input')] as HTMLInputElement[];
		expect([required!.matches(':invalid'), email!.matches(':invalid')]).toEqual([true, false]);

		required!.value = 'ada';
		email!.value = 'not an address';
		expect([required!.matches(':valid'), email!.matches(':invalid')]).toEqual([true, true]);
	});

	it('match :in-range and :out-of-range on the value', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = '<input type="number" min="1" max="5" value="3">';
		const input = document.querySelector('input') as HTMLInputElement;
		expect(input.matches(':in-range')).toBe(true);

		input.value = '9';
		expect([input.matches(':in-range'), input.matches(':out-of-range')]).toEqual([false, true]);
	});
});

describe(':indeterminate', () => {
	it('follows a checkbox’s indeterminate property, which has no attribute', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = '<input type="checkbox">';
		const checkbox = document.querySelector('input') as HTMLInputElement;
		expect(checkbox.matches(':indeterminate')).toBe(false);

		checkbox.indeterminate = true;
		expect(checkbox.matches(':indeterminate')).toBe(true);
		// A click clears it, as it checks the box.
		checkbox.click();
		expect([checkbox.matches(':indeterminate'), checkbox.matches(':checked')]).toEqual([
			false,
			true,
		]);
	});
});
