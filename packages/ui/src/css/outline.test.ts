import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';

describe('outline', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('draws a ring around the border box that takes no space', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 5 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1px 2px"><span style="display: flex; outline: 1px solid rgb(255 0 0)">abc</span>d</div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ┌───┐', ' │abc│', ' └───┘', '', '']);
		// The text beside it keeps its place, under the ring's right side.
		expect(terminal.getCell(1, 5).char).toBe('│');
		expect(terminal.getCell(1, 1).fg).toEqual({ r: 255, g: 0, b: 0 });
	});

	it('moves the ring out by outline-offset', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 7 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 2px 3px"><span style="display: flex; outline: 1px solid; outline-offset: 1px">ab</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ┌────┐', ' │    │', ' │ ab │', ' │    │', ' └────┘', '', '']);
	});

	it('draws nothing for outline-style none, and follows a change of style', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1px 2px"><span style="display: flex; outline: 1px none">ab</span></div>';
		const span = document.querySelector('span')!;

		await expect.poll(() => terminal.screen.getLines()).toEqual(['', '  ab', '']);
		span.setAttribute('style', 'display: flex; outline: 1px solid');
		await expect.poll(() => terminal.screen.getLines()).toEqual([' ┌──┐', ' │ab│', ' └──┘']);
		span.setAttribute('style', 'display: flex');
		await expect.poll(() => terminal.screen.getLines()).toEqual(['', '  ab', '']);
	});

	it('rounds the ring to follow border-radius', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 5 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1px 2px"><span style="display: flex; outline: 1px solid; border-radius: 1px">abc</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ╭───╮', ' │abc│', ' ╰───╯', '', '']);
	});

	it('draws outline: auto as a focus ring inside the edge cells, over nothing around it', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.innerHTML =
			'<div>above</div><div>a<span style="display: flex; padding: 0 1px; outline: auto">bc</span>d</div><div>below</div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['above', 'a▏bc▕d', 'below']);
		expect(terminal.getCell(1, 2).underline).toBe('single');
		expect(terminal.getCell(1, 0).underline).toBe(false);
	});
});
