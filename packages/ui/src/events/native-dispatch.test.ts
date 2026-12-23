import { describe, expect, it } from 'vitest';
import { createNativeDispatch } from './native-dispatch.ts';
import {
	createHTMLDocument,
	type HTMLButtonElement,
	type HTMLInputElement,
	type KeyboardEvent,
} from '../dom.ts';

describe('KeyboardEvent.keyCode', () => {
	it('supplies compatibility codes for native key events', () => {
		const document = createHTMLDocument(() => {});
		const dispatch = createNativeDispatch(document);
		const received: [string, number, boolean][] = [];
		document.body!.addEventListener('keydown', (event) => {
			const keyboard = event as KeyboardEvent;
			received.push([keyboard.key, keyboard.keyCode, keyboard.isTrusted]);
		});

		dispatch({ type: 'keydown', key: 'Tab', code: 'Tab' });
		dispatch({ type: 'keydown', key: 'Tab', code: 'Tab', shiftKey: true });
		dispatch({ type: 'keydown', key: 'A', code: 'KeyA', shiftKey: true });
		dispatch({ type: 'keydown', key: '!', code: 'Digit1', shiftKey: true });
		dispatch({ type: 'keydown', key: 'Unidentified' });

		expect(received).toEqual([
			['Tab', 9, true],
			['Tab', 9, true],
			['A', 65, true],
			['!', 49, true],
			['Unidentified', 0, true],
		]);
	});
});

describe('Native Tab navigation', () => {
	it('wraps Tab and Shift+Tab within the document', () => {
		const document = createHTMLDocument(() => {});
		const dispatch = createNativeDispatch(document);
		const first = document.createElement('button') as HTMLButtonElement;
		const last = document.createElement('button') as HTMLButtonElement;
		document.body!.append(first, last);

		last.focus();
		dispatch({ type: 'keydown', key: 'Tab' });
		expect(document.activeElement).toBe(first);

		dispatch({ type: 'keydown', key: 'Tab', shiftKey: true });
		expect(document.activeElement).toBe(last);
	});

	it.each([false, true])('honors preventDefault with shiftKey=%s', (shiftKey) => {
		const document = createHTMLDocument(() => {});
		const dispatch = createNativeDispatch(document);
		const first = document.createElement('button') as HTMLButtonElement;
		const last = document.createElement('button') as HTMLButtonElement;
		document.body!.append(first, last);
		const current = shiftKey ? last : first;
		const next = shiftKey ? first : last;
		current.focus();
		current.addEventListener('keydown', (event) => event.preventDefault(), { once: true });

		dispatch({ type: 'keydown', key: 'Tab', shiftKey });
		expect(document.activeElement).toBe(current);

		dispatch({ type: 'keydown', key: 'Tab', shiftKey });
		expect(document.activeElement).toBe(next);
	});
});

describe('Native text editing', () => {
	it.each([
		['Backspace', 'text', 'a👩‍💻c', 6, 6, 'ac'],
		['Delete', 'text', 'a👩‍💻c', 1, 1, 'ac'],
		['Delete', 'text', 'abcd', 1, 3, 'ad'],
		['Backspace', 'password', '   ', 2, 2, '  '],
	] as const)(
		'%s in a %s input with value "%s" and selection [%i, %i]',
		(key, type, value, start, end, expected) => {
			const document = createHTMLDocument(() => {});
			const dispatch = createNativeDispatch(document);
			const input = document.createElement('input') as HTMLInputElement;
			input.type = type;
			input.value = value;
			document.body!.append(input);
			input.focus();
			input.setSelectionRange(start, end);

			const events: string[] = [];
			for (const eventType of ['beforeinput', 'input', 'textInput']) {
				input.addEventListener(eventType, (event) => events.push(event.type));
			}
			dispatch({ type: 'keydown', key });
			dispatch({ type: 'keyup', key });

			expect(input.value).toBe(expected);
			expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);
			expect(events).toEqual(['beforeinput', 'input']);
		},
	);

	it('respects beforeinput cancellation when replacing the selection in a tab-focused input', () => {
		const document = createHTMLDocument(() => {});
		const dispatch = createNativeDispatch(document);
		const button = document.createElement('button') as HTMLButtonElement;
		const input = document.createElement('input') as HTMLInputElement;
		document.body!.append(button, input);
		button.focus();
		dispatch({ type: 'keydown', key: 'Tab' });
		input.value = 'cat';
		input.setSelectionRange(1, 2);

		const values: string[] = [];
		input.addEventListener('input', () => values.push(input.value));
		input.addEventListener('beforeinput', (event) => event.preventDefault(), { once: true });
		dispatch({ type: 'keydown', key: 'u' });
		expect(input.value).toBe('cat');
		expect([input.selectionStart, input.selectionEnd]).toEqual([1, 2]);
		expect(values).toEqual([]);

		dispatch({ type: 'keydown', key: 'u' });
		expect(values).toEqual(['cut']);
		expect([input.selectionStart, input.selectionEnd]).toEqual([2, 2]);
	});
});
