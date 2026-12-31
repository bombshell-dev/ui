import { createTerm, type Op, type RenderInfo } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../test/ui.ts';
import { createHTMLDocument, type HTMLInputElement } from '../dom.ts';
import { Layout } from './layout.ts';

/** The x offset each text field's content clip asks for, in document order. */
function offsets(ops: readonly Op[]): (number | undefined)[] {
	return ops.flatMap((op) =>
		'id' in op && op.id.endsWith(' content') && 'clip' in op ? [op.clip?.offset?.x] : [],
	);
}

/** A five-cell text field, focused, alone on a one-row terminal: its first cell is padding. */
async function field(): Promise<
	TestUI & { input: HTMLInputElement; line: () => string | undefined }
> {
	const ui = await createTestUI({ cols: 12, rows: 1 });
	const input = ui.document.createElement('input') as HTMLInputElement;
	input.setAttribute('size', '5');
	ui.document.body!.appendChild(input);
	input.focus();
	return Object.assign(ui, { input, line: () => ui.terminal.screen.getLines()[0] });
}

describe('caret scrolling', () => {
	it('scrolls a text field sideways to keep the caret in view', async () => {
		await using ui = await field();
		ui.terminal.type('abcdefghij');
		// The caret sits after the value, in a cell of its own.
		await expect.poll(ui.line).toBe(' ghij');
		ui.terminal.press('Ctrl+A');
		await expect.poll(ui.line).toBe(' abcde');
		ui.terminal.press('Ctrl+E');
		await expect.poll(ui.line).toBe(' ghij');
	});

	it('keeps the value still while the caret moves inside the box', async () => {
		await using ui = await field();
		ui.terminal.type('abcdefghij');
		await expect.poll(ui.line).toBe(' ghij');
		// Off the end, the caret's own cell goes, so the value settles one cell right and stays there.
		ui.terminal.press('ArrowLeft');
		await expect.poll(ui.line).toBe(' fghij');
		ui.terminal.press('ArrowLeft');
		ui.terminal.press('ArrowLeft');
		ui.terminal.press('ArrowLeft');
		await expect.poll(() => ui.input.selectionStart).toBe(6);
		// Scrolling from scratch would put the caret on the box's last cell and show `cdefg`.
		await expect.poll(ui.line).toBe(' fghij');
		// Past the left edge it scrolls again, by as little as it takes.
		ui.terminal.press('ArrowLeft');
		ui.terminal.press('ArrowLeft');
		await expect.poll(ui.line).toBe(' efghi');
	});

	it('scrolls back to the start when the field loses focus, and to the caret when it gets it back', async () => {
		await using ui = await field();
		ui.terminal.type('abcdefghij');
		await expect.poll(ui.line).toBe(' ghij');
		ui.input.blur();
		await expect.poll(ui.line).toBe(' abcde');
		ui.input.focus();
		await expect.poll(ui.line).toBe(' ghij');
	});

	it('clamps the scroll when the value shrinks', async () => {
		await using ui = await field();
		ui.terminal.type('abcdefghij');
		await expect.poll(ui.line).toBe(' ghij');
		ui.input.value = 'xy';
		await expect.poll(ui.line).toBe(' xy');
	});

	it('scrolls a password field by its bullets', async () => {
		await using ui = await field();
		ui.input.type = 'password';
		ui.terminal.type('secret');
		await expect.poll(ui.line).toBe(' ••••');
	});

	it('starts a focused field from the offset tty applied last frame, and a blurred one from the start', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML =
			'<input value="abcdefghij" size="5"><input value="abcdefghij" size="5">';
		const [first, second] = document.querySelectorAll('input') as unknown as HTMLInputElement[];
		const layout = new Layout(document.body!);
		// The first frame has no info yet.
		first!.focus();
		expect(offsets([...layout.layout()])).toEqual([0, 0]);

		const applied = { x: 4, y: 0 };
		const info: RenderInfo = {
			get: (id) =>
				id.endsWith(' content')
					? ({ offset: applied } as ReturnType<RenderInfo['get']>)
					: undefined,
			at: () => [],
		};
		expect(offsets([...layout.layout({ info })])).toEqual([4, 0]);
		second!.focus();
		expect(offsets([...layout.layout({ info })])).toEqual([0, 4]);
	});

	it('lays a focused field and its ancestors out afresh instead of replaying them', async () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = '<div><input value="abcdefghij" size="5"></div><span>x</span>';
		const input = document.querySelector('input') as HTMLInputElement;
		const layout = new Layout(document.body!);
		const term = await createTerm({ width: 20, height: 2 });
		input.focus();
		let result = term.render([...layout.layout()]);
		const wrapper = document.querySelector('div')!;

		// Nothing changed, but the focused field asks again from the offset tty applied, not one a replay repeats.
		let ops = [...layout.layout({ changes: new Set(), info: result.info })];
		expect(ops.some((op) => 'id' in op && op.id.endsWith(' content'))).toBe(true);
		result = term.render(ops);

		// Blurred, it replays like any unchanged subtree.
		input.blur();
		result = term.render([...layout.layout()]);
		ops = [...layout.layout({ changes: new Set(), info: result.info })];
		expect(ops.some((op) => 'id' in op && op.id.endsWith(' content'))).toBe(false);
		expect(wrapper.isConnected).toBe(true);
	});

	it('scrolls back to the start when a new field takes focus by Tab', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 1 });
		ui.document.body!.innerHTML = '<input size="5"><input size="5">';
		const [first] = ui.document.querySelectorAll('input') as unknown as HTMLInputElement[];
		first!.focus();
		ui.terminal.type('abcdefghij');
		await expect.poll(() => ui.terminal.screen.getLines()[0]).toBe(' ghij');
		ui.terminal.press('Tab');
		await expect.poll(() => ui.terminal.screen.getLines()[0]).toBe(' abcde');
	});

	it('shows the placeholder from its start once a scrolled value is cleared', async () => {
		await using ui = await field();
		ui.input.setAttribute('placeholder', 'placeholder');
		ui.terminal.type('abcdefghij');
		await expect.poll(ui.line).toBe(' ghij');
		ui.terminal.press('Ctrl+U');
		await expect.poll(ui.line).toBe(' place');
	});

	it('scrolls back to a selection start that is off the left edge', async () => {
		await using ui = await field();
		ui.terminal.type('abcdefghij');
		await expect.poll(ui.line).toBe(' ghij');
		ui.input.setSelectionRange(1, 10, 'backward');
		await expect.poll(ui.line).toBe(' bcdef');
	});
});
