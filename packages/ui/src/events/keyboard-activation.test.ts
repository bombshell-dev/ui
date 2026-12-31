import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeEventDispatch } from './native-dispatch.ts';
import {
	createHTMLDocument,
	type Document,
	type HTMLButtonElement,
	type HTMLDetailsElement,
	type HTMLElement,
	type HTMLFormElement,
	type HTMLInputElement,
	type HTMLSelectElement,
	type SubmitEvent,
} from '../dom.ts';

interface Fixture {
	document: Document;
	dispatch: NativeEventDispatch;
	press(key: string, modifiers?: { shiftKey?: boolean; ctrlKey?: boolean }): void;
	pointAt(element: HTMLElement): void;
	$<T extends HTMLElement>(selector: string): T;
	clicks: { target: string; isTrusted: boolean }[];
}

function setup(html: string): Fixture {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = html;
	let pointed: HTMLElement | null = null;
	const dispatch = createNativeDispatch(document, { elementFromPoint: () => pointed });
	const pointAt = (element: HTMLElement): void => {
		pointed = element;
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });
	};
	const press = (key: string, modifiers: { shiftKey?: boolean; ctrlKey?: boolean } = {}): void => {
		dispatch({ type: 'keydown', key, ...modifiers });
		dispatch({ type: 'keyup', key, ...modifiers });
	};
	const $ = <T extends HTMLElement>(selector: string): T => document.querySelector(selector) as T;
	const clicks: { target: string; isTrusted: boolean }[] = [];
	document.addEventListener('click', (event) => {
		const target = event.target as HTMLElement;
		clicks.push({ target: target.id || target.localName, isTrusted: event.isTrusted });
	});
	return { document, dispatch, press, pointAt, $, clicks };
}

describe('keyboard activation', () => {
	it('clicks a button on Enter keydown and on Space keyup', () => {
		const { dispatch, press, $, clicks } = setup('<button id=b>Go</button>');
		$('#b').focus();

		dispatch({ type: 'keydown', key: 'Enter' });
		expect(clicks).toEqual([{ target: 'b', isTrusted: true }]);
		dispatch({ type: 'keyup', key: 'Enter' });

		dispatch({ type: 'keydown', key: ' ' });
		expect(clicks).toHaveLength(1);
		dispatch({ type: 'keyup', key: ' ' });
		expect(clicks).toHaveLength(2);

		press(' ', { ctrlKey: true });
		expect(clicks).toHaveLength(2);
	});

	it('does not click on Space when keydown or keyup was canceled', () => {
		const { document, dispatch, $, clicks } = setup('<button id=b>Go</button>');
		$('#b').focus();
		const cancel = (event: Event): void => event.preventDefault();

		document.addEventListener('keydown', cancel);
		dispatch({ type: 'keydown', key: ' ' });
		document.removeEventListener('keydown', cancel);
		dispatch({ type: 'keyup', key: ' ' });

		document.addEventListener('keyup', cancel);
		dispatch({ type: 'keydown', key: ' ' });
		dispatch({ type: 'keyup', key: ' ' });
		expect(clicks).toEqual([]);
	});

	it('drops a Space press when another key comes before its release', () => {
		const { dispatch, $, clicks } = setup('<button id=b>Go</button>');
		$('#b').focus();
		dispatch({ type: 'keydown', key: ' ' });
		dispatch({ type: 'keydown', key: 'a' });
		dispatch({ type: 'keyup', key: ' ' });
		expect(clicks).toEqual([]);
	});

	it('toggles a checkbox on Space but not Enter, firing input and change', () => {
		const { document, press, $ } = setup('<input type=checkbox id=c>');
		const checkbox = $<HTMLInputElement>('#c');
		const events: string[] = [];
		for (const type of ['click', 'input', 'change']) {
			document.addEventListener(type, () => events.push(type));
		}
		checkbox.focus();

		press('Enter');
		expect(checkbox.checked).toBe(false);
		press(' ');
		expect(checkbox.checked).toBe(true);
		expect(events).toEqual(['click', 'input', 'change']);
	});

	it('follows a link on Enter only', () => {
		const { press, $, clicks } = setup('<a id=a href="/x">x</a><a id=plain tabindex=0>y</a>');
		$('#a').focus();
		press(' ');
		expect(clicks).toEqual([]);
		press('Enter');
		expect(clicks).toEqual([{ target: 'a', isTrusted: true }]);

		$('#plain').focus();
		press('Enter');
		expect(clicks).toHaveLength(1);
	});

	it('opens and closes details from its summary', async () => {
		const { press, $ } = setup('<details id=d><summary id=s>More</summary><p>Body</p></details>');
		const details = $<HTMLDetailsElement>('#d');
		const toggles: string[] = [];
		details.addEventListener('toggle', (event) => {
			const { oldState, newState } = event as Event & { oldState: string; newState: string };
			toggles.push(`${oldState}->${newState}`);
		});
		$('#s').focus();

		press('Enter');
		expect(details.open).toBe(true);
		press(' ');
		expect(details.open).toBe(false);
		press(' ');
		expect(details.open).toBe(true);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(toggles).toEqual(['closed->open']);
	});

	it('moves through a radio group with arrow keys, wrapping and skipping disabled ones', () => {
		const { document, press, $ } = setup(`
			<input type=radio name=r id=a checked>
			<input type=radio name=r id=b disabled>
			<input type=radio name=r id=c>
			<input type=radio name=other id=d>`);
		const changes: string[] = [];
		document.addEventListener('change', (event) => changes.push((event.target as HTMLElement).id));
		$('#a').focus();

		press('ArrowDown');
		expect(document.activeElement).toBe($('#c'));
		expect($<HTMLInputElement>('#c').checked).toBe(true);
		expect($<HTMLInputElement>('#a').checked).toBe(false);

		press('ArrowRight');
		expect(document.activeElement).toBe($('#a'));
		press('ArrowUp');
		expect(document.activeElement).toBe($('#c'));
		expect(changes).toEqual(['c', 'a', 'c']);
		expect($<HTMLInputElement>('#d').checked).toBe(false);
	});

	it('chooses select options with arrow keys, Home and End', () => {
		const { document, press, $ } = setup(`
			<select id=s>
				<option>one</option>
				<option disabled>two</option>
				<option>three</option>
				<option>four</option>
			</select>`);
		const select = $<HTMLSelectElement>('#s');
		const events: string[] = [];
		for (const type of ['input', 'change']) {
			document.addEventListener(type, () => events.push(`${type}:${select.value}`));
		}
		select.focus();

		press('ArrowDown');
		expect(select.value).toBe('three');
		press('End');
		expect(select.value).toBe('four');
		press('ArrowDown');
		press('Home');
		expect(select.value).toBe('one');
		press('ArrowUp');
		expect(events).toEqual([
			'input:three',
			'change:three',
			'input:four',
			'change:four',
			'input:one',
			'change:one',
		]);
	});
});

describe('radio group tab stop', () => {
	function order(html: string, keys: { shiftKey?: boolean }[]): string[] {
		const { document, dispatch, $ } = setup(html);
		$('#start').focus();
		return keys.map((modifiers) => {
			dispatch({ type: 'keydown', key: 'Tab', ...modifiers });
			return (document.activeElement as HTMLElement).id;
		});
	}
	const forward = { shiftKey: false };
	const back = { shiftKey: true };

	it('stops once on a group, at its checked radio button', () => {
		const html = `<button id=start>A</button>
			<input type=radio name=g id=r1><input type=radio name=g id=r2 checked><input type=radio name=g id=r3>
			<button id=end>B</button>`;
		expect(order(html, [forward, forward, back, back])).toEqual(['r2', 'end', 'r2', 'start']);
	});

	it('stops at the first radio button it meets when none is checked', () => {
		const html = `<button id=start>A</button>
			<input type=radio name=g id=r1><input type=radio name=g id=r2><input type=radio name=g id=r3>
			<button id=end>B</button>`;
		expect(order(html, [forward, forward, back])).toEqual(['r1', 'end', 'r3']);
	});

	it('treats unnamed radio buttons as groups of one, and skips a checked one that cannot take focus', () => {
		expect(
			order(
				`<button id=start>A</button><input type=radio id=u1><input type=radio id=u2>
				<input type=radio name=g id=r1><input type=radio name=g id=r2 checked disabled><button id=end>B</button>`,
				[forward, forward, forward, forward],
			),
		).toEqual(['u1', 'u2', 'r1', 'end']);
	});

	it('moves on from an element outside the focus order, wrapping past the end', () => {
		expect(
			order('<button id=a>A</button><button id=b>B</button><div id=start tabindex=-1>x</div>', [
				forward,
			]),
		).toEqual(['a']);
	});

	it('keeps groups in different forms apart', () => {
		expect(
			order(
				`<button id=start>A</button><form><input type=radio name=g id=f1></form><form><input type=radio name=g id=f2></form>`,
				[forward, forward],
			),
		).toEqual(['f1', 'f2']);
	});
});

describe('form submission', () => {
	function submissions(form: HTMLFormElement): (string | null)[] {
		const submitted: (string | null)[] = [];
		form.addEventListener('submit', (event) => {
			const { submitter } = event as SubmitEvent;
			submitted.push(submitter ? submitter.id : null);
			event.preventDefault();
		});
		return submitted;
	}

	it('submits on Enter in a field through the first submit button', () => {
		const { press, $, clicks } = setup(`
			<form id=f>
				<input id=t>
				<input id=u>
				<button id=first disabled>First</button>
				<button id=second>Second</button>
			</form>`);
		const submitted = submissions($('#f'));
		$('#t').focus();
		press('Enter');
		// The default button is the first submit button; a disabled one blocks implicit submission.
		expect(submitted).toEqual([]);
		($('#first') as HTMLButtonElement).disabled = false;
		press('Enter');
		expect(submitted).toEqual(['first']);
		expect(clicks).toEqual([{ target: 'first', isTrusted: true }]);
	});

	it('submits a form without a submit button on Enter only when it has one field', () => {
		const one = setup('<form id=f><input id=t><input type=checkbox></form>');
		const submittedOne = submissions(one.$('#f'));
		one.$('#t').focus();
		one.press('Enter');
		expect(submittedOne).toEqual([null]);

		const two = setup('<form id=f><input id=t><input id=u></form>');
		const submittedTwo = submissions(two.$('#f'));
		two.$('#t').focus();
		two.press('Enter');
		expect(submittedTwo).toEqual([]);
	});
});

describe('keyboard edge cases', () => {
	it('submits on Enter in a checkbox or radio button', () => {
		const { document, dispatch, $ } = setup(
			'<form id=f><input type=checkbox id=c><input type=radio id=r name=g><button>Go</button></form>',
		);
		const submits: string[] = [];
		document.addEventListener('submit', (event) => {
			event.preventDefault();
			submits.push((event.target as HTMLFormElement).id);
		});
		$('#c').focus();
		dispatch({ type: 'keydown', key: 'Enter' });
		$('#r').focus();
		dispatch({ type: 'keydown', key: 'Enter' });
		expect(submits).toEqual(['f', 'f']);
	});

	it('skips radio buttons that are not rendered with arrow keys', () => {
		const { document, press, $ } = setup(`
			<input type=radio name=g id=a><input type=radio name=g id=b hidden>
			<input type=radio name=g id=c style="display: none"><span style="display: none"><input type=radio name=g id=d></span>
			<input type=radio name=g id=e>`);
		$('#a').focus();
		press('ArrowDown');
		expect(document.activeElement).toBe($('#e'));
		expect($<HTMLInputElement>('#e').checked).toBe(true);
	});

	it('steps select options from a disabled selected option', () => {
		const { press, $ } = setup(
			'<select id=s><option>a</option><option disabled selected>b</option><option>c</option></select>',
		);
		const select = $<HTMLSelectElement>('#s');
		select.focus();
		press('ArrowDown');
		expect(select.selectedIndex).toBe(2);
		select.selectedIndex = 1;
		press('ArrowUp');
		expect(select.selectedIndex).toBe(0);
	});
});
