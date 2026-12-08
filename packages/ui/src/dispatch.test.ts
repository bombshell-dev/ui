import { describe, expect, it } from 'vitest';
import { createNativeDispatch } from './dispatch.ts';
import { createHTMLDocument, type HTMLButtonElement, type KeyboardEvent } from './dom.ts';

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
