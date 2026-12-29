import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeEventDispatch } from './native-dispatch.ts';
import { MouseEvent } from './ui-events.ts';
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

	it('submits from a submit button, by click or key, and resets from a reset button', () => {
		const { press, $ } = setup(`
			<form id=f>
				<input id=t value=a>
				<button id=go>Go</button>
				<button id=plain type=button>Plain</button>
				<input id=r type=reset>
			</form>`);
		const form = $<HTMLFormElement>('#f');
		const submitted = submissions(form);

		$('#go').click();
		$('#plain').click();
		$('#go').focus();
		press('Enter');
		press(' ');
		expect(submitted).toEqual(['go', 'go', 'go']);

		$<HTMLInputElement>('#t').value = 'b';
		$('#r').click();
		expect($<HTMLInputElement>('#t').value).toBe('a');
	});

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

	it('checks requestSubmit() submitters', () => {
		const { $ } = setup(`
			<form id=f><button id=b>B</button><button id=n type=button>N</button></form>
			<form id=g><button id=other>O</button></form>`);
		const form = $<HTMLFormElement>('#f');
		const submitted = submissions(form);
		form.requestSubmit();
		form.requestSubmit($('#b'));
		expect(submitted).toEqual([null, 'b']);
		expect(() => form.requestSubmit($('#n'))).toThrow(TypeError);
		expect(() => form.requestSubmit($('#other'))).toThrow(
			expect.objectContaining({ name: 'NotFoundError' }),
		);
	});
});

describe('label activation', () => {
	it('clicks and focuses its control, unless the click was on interactive content', () => {
		const { document, pointAt, $ } = setup(`
			<label id=l><span id=text>Agree</span> <input type=checkbox id=c> <a id=link href="/x">terms</a></label>
			<label for=t id=lt>Name</label><input id=t>`);
		const checkbox = $<HTMLInputElement>('#c');

		$('#text').click();
		expect(checkbox.checked).toBe(true);
		$('#c').click();
		expect(checkbox.checked).toBe(false);
		$('#link').click();
		expect(checkbox.checked).toBe(false);

		$('#lt').click();
		expect(document.activeElement).not.toBe($('#t'));
		pointAt($('#lt'));
		expect(document.activeElement).toBe($('#t'));
	});

	it('does nothing for a disabled control, and does not recurse through nested labels', () => {
		const { $ } = setup(`
			<label id=l1 for=c><input type=checkbox id=c disabled></label>
			<label id=outer for=x><label id=inner for=x2><span id=s>both</span></label></label>
			<input type=checkbox id=x><input type=checkbox id=x2>`);
		$('#l1').click();
		expect($<HTMLInputElement>('#c').checked).toBe(false);
		$('#s').click();
		expect($<HTMLInputElement>('#x2').checked).toBe(true);
		expect($<HTMLInputElement>('#x').checked).toBe(false);
	});

	it('survives a label whose control is inside another label for it', () => {
		const { $ } = setup(
			`<label id=a for=c><label id=b for=c>x<input type=checkbox id=c></label></label>`,
		);
		expect(() => $('#a').click()).not.toThrow();
		expect(() => $('#b').click()).not.toThrow();
	});

	it('forwards modifier keys to its control', () => {
		const { $ } = setup('<label id=l for=b>Go</label><button id=b>Go</button>');
		let shift: boolean | undefined;
		$('#b').addEventListener('click', (event) => {
			shift = (event as MouseEvent).shiftKey;
		});
		$('#l').dispatchEvent(new MouseEvent('click', { shiftKey: true }));
		expect(shift).toBe(true);
	});
});

describe('activation edge cases', () => {
	it('leaves details alone when the click was on a control inside its summary', () => {
		const { $ } = setup(
			'<details id=d><summary id=s>More <input type=checkbox id=c> <input id=t></summary>x</details>',
		);
		$('#c').click();
		$('#t').click();
		expect($<HTMLDetailsElement>('#d').open).toBe(false);
		$('#s').click();
		expect($<HTMLDetailsElement>('#d').open).toBe(true);
	});

	it('restores checkedness when a listener changes the type and cancels, and fires nothing', () => {
		const { document, $ } = setup('<input type=checkbox id=c>');
		const checkbox = $<HTMLInputElement>('#c');
		const events: string[] = [];
		checkbox.addEventListener('input', () => events.push('input'));
		checkbox.addEventListener('click', () => {
			checkbox.type = 'text';
		});
		checkbox.click();
		expect(events).toEqual([]);
		checkbox.type = 'checkbox';
		checkbox.addEventListener('click', (event) => event.preventDefault());
		checkbox.click();
		expect(checkbox.checked).toBe(true);
		expect(document).toBeDefined();
	});

	it('gives an empty value for null in the default value modes', () => {
		const { $ } = setup('<input type=checkbox id=c value=x><input type=hidden id=h value=x>');
		for (const id of ['#c', '#h']) {
			const input = $<HTMLInputElement>(id);
			input.value = null as unknown as string;
			expect(input.getAttribute('value')).toBe('');
		}
	});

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

	it('skips hidden radio buttons with arrow keys', () => {
		const { document, press, $ } = setup(
			'<input type=radio name=g id=a><input type=radio name=g id=b hidden><input type=radio name=g id=c>',
		);
		$('#a').focus();
		press('ArrowDown');
		expect(document.activeElement).toBe($('#c'));
		expect($<HTMLInputElement>('#c').checked).toBe(true);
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

	it('does not click a disabled fieldset', () => {
		const { $, clicks } = setup('<fieldset id=f disabled></fieldset>');
		$('#f').click();
		expect(clicks).toEqual([]);
	});
});
