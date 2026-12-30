import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeEventDispatch } from './native-dispatch.ts';
import { MouseEvent } from './ui-events.ts';
import {
	createHTMLDocument,
	type Document,
	type HTMLDetailsElement,
	type HTMLElement,
	type HTMLFormElement,
	type HTMLInputElement,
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

describe('click activation', () => {
	it('toggles a checkbox and fires input and change, or rolls back when canceled', () => {
		const { document, $ } = setup('<input type=checkbox id=c>');
		const checkbox = $<HTMLInputElement>('#c');
		const events: string[] = [];
		for (const type of ['click', 'input', 'change']) {
			document.addEventListener(type, () => events.push(type));
		}
		checkbox.click();
		expect(checkbox.checked).toBe(true);
		expect(events).toEqual(['click', 'input', 'change']);
		const cancel = (event: Event): void => event.preventDefault();
		checkbox.addEventListener('click', cancel);
		checkbox.click();
		expect(checkbox.checked).toBe(true);
	});

	it('keeps the content of a closed details out of the focus order', () => {
		const { document, dispatch, $ } = setup(
			'<button id=a>A</button><details id=d><summary id=s>More</summary><input id=i></details><button id=b>B</button>',
		);
		$('#a').focus();
		dispatch({ type: 'keydown', key: 'Tab' });
		expect(document.activeElement).toBe($('#s'));
		dispatch({ type: 'keydown', key: 'Tab' });
		expect(document.activeElement).toBe($('#b'));
		$('#i').focus();
		expect(document.activeElement).toBe($('#b'));
		$<HTMLDetailsElement>('#d').open = true;
		$('#i').focus();
		expect(document.activeElement).toBe($('#i'));
	});

	it('opens and closes details from its summary, coalescing toggle events', async () => {
		const { $ } = setup('<details id=d><summary id=s>More</summary><p>Body</p></details>');
		const details = $<HTMLDetailsElement>('#d');
		const toggles: string[] = [];
		details.addEventListener('toggle', (event) => {
			const { oldState, newState } = event as Event & { oldState: string; newState: string };
			toggles.push(`${oldState}->${newState}`);
		});
		$('#s').click();
		expect(details.open).toBe(true);
		$('#s').click();
		$('#s').click();
		expect(details.open).toBe(true);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(toggles).toEqual(['closed->open']);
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

	it('submits from a submit button, and resets from a reset button', () => {
		const { $ } = setup(`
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
		expect(submitted).toEqual(['go']);

		$<HTMLInputElement>('#t').value = 'b';
		$('#r').click();
		expect($<HTMLInputElement>('#t').value).toBe('a');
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

	it('does not click a disabled fieldset', () => {
		const { $, clicks } = setup('<fieldset id=f disabled></fieldset>');
		$('#f').click();
		expect(clicks).toEqual([]);
	});
});
