import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeEventDispatch } from './native-dispatch.ts';
import { createHTMLDocument, type Document, type HTMLElement } from '../dom.ts';

interface Fixture {
	document: Document;
	dispatch: NativeEventDispatch;
	$(selector: string): HTMLElement;
	active(): string[];
	pointAt(element: HTMLElement): void;
}

function setup(html: string): Fixture {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = html;
	let pointed: HTMLElement | null = null;
	const dispatch = createNativeDispatch(document, { elementFromPoint: () => pointed });
	return {
		document,
		dispatch,
		$: (selector) => document.querySelector(selector) as HTMLElement,
		active: () =>
			[...document.querySelectorAll(':active')].map((element) => element.id || element.localName),
		pointAt(element) {
			pointed = element;
		},
	};
}

describe(':active', () => {
	it('matches what the primary button presses and its ancestors, until it is released', () => {
		const { dispatch, $, active, pointAt } = setup(
			'<div id=outer><button id=b><span id=s>Go</span></button></div>',
		);
		pointAt($('#s'));
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 2 });
		expect(active()).toEqual([]);
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 2 });

		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		expect(active()).toEqual(['html', 'body', 'outer', 'b', 's']);
		expect($('#b').matches(':active')).toBe(true);
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });
		expect(active()).toEqual([]);
	});

	it('matches disabled controls and the control of a pressed label', () => {
		const { dispatch, $, active, pointAt } = setup(
			'<label id=l for=b>Label</label><button id=b disabled>Off</button>',
		);
		pointAt($('#l'));
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		expect(active()).toEqual(['html', 'body', 'l', 'b']);
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });

		pointAt($('#b'));
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		expect($('#b').matches(':active')).toBe(true);
	});

	it('clears when the pressed element is removed', () => {
		const { dispatch, $, active, pointAt } = setup('<div id=d><button id=b>Go</button></div>');
		pointAt($('#b'));
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		$('#b').remove();
		expect(active()).toEqual([]);
	});

	it('holds while Space is down on a button or checkbox, and clears on release, other keys or blur', () => {
		const { dispatch, $, active } = setup(
			'<button id=b>Go</button><input type=checkbox id=c><input id=t>',
		);
		$('#b').focus();
		dispatch({ type: 'keydown', key: ' ' });
		expect(active()).toEqual(['b']);
		dispatch({ type: 'keyup', key: ' ' });
		expect(active()).toEqual([]);

		dispatch({ type: 'keydown', key: ' ' });
		dispatch({ type: 'keydown', key: 'a' });
		expect(active()).toEqual([]);

		$('#c').focus();
		dispatch({ type: 'keydown', key: ' ' });
		expect($('#c').matches(':active')).toBe(true);
		dispatch({ type: 'keydown', key: 'Tab' });
		expect(active()).toEqual([]);

		// Space in a text field types instead.
		$('#t').focus();
		dispatch({ type: 'keydown', key: ' ' });
		expect(active()).toEqual([]);
	});

	it('does not hold when the Space keydown was canceled', () => {
		const { document, dispatch, $, active } = setup('<button id=b>Go</button>');
		document.addEventListener('keydown', (event) => event.preventDefault());
		$('#b').focus();
		dispatch({ type: 'keydown', key: ' ' });
		expect(active()).toEqual([]);
	});
});
