import { describe, expect, it } from 'vitest';
import { createNativeDispatch } from './dispatch.ts';
import { createHTMLDocument, KeyboardEvent } from './dom.ts';

describe('KeyboardEvent.keyCode', () => {
	it('defaults to zero for constructed events and accepts an explicit legacy code', () => {
		expect(new KeyboardEvent('keydown', { key: 'Tab' }).keyCode).toBe(0);
		expect(new KeyboardEvent('keydown', { key: 'Tab', keyCode: 9 }).keyCode).toBe(9);
	});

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
