import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../test/ui.ts';
import type { HTMLInputElement } from '../dom.ts';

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
});
