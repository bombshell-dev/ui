import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import type { Element } from '../dom.ts';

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
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: 1px solid rgb(255 0 0)">abc</span>d</div>';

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
			'<div style="padding: 2lh 3ch"><span style="display: flex; outline: 1px solid; outline-offset: 1ch">ab</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ┌────┐', ' │    │', ' │ ab │', ' │    │', ' └────┘', '', '']);
	});

	it('draws nothing for outline-style none, and follows a change of style', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: 1px none">ab</span></div>';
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
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: 1px solid; border-radius: 1px">abc</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ╭───╮', ' │abc│', ' ╰───╯', '', '']);
	});

	it('draws an inset ring for a negative outline-offset', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 5 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch"><span style="display: flex; padding: 1lh 2ch; outline: 1px solid; outline-offset: -1ch">ab</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual(['', '  ┌────┐', '  │ ab │', '  └────┘', '']);
	});

	it('draws further in for a more negative offset, but keeps the ring twice its width across', async () => {
		const ring = async (offset: number, lines: string[]): Promise<void> => {
			await using ui = await createTestUI({ cols: 14, rows: 7 });
			ui.document.body!.innerHTML = `<div style="padding: 1lh 1ch"><span style="display: flex; padding: 2lh 4ch; outline: 1px solid; outline-offset: ${offset}ch">ab</span></div>`;
			// The box is 10 by 5 cells. Its size comes from the first frame, so the ring settles on the next.
			await expect.poll(() => ui.terminal.screen.getLines()).toEqual(lines);
		};
		// An offset is one length for both axes: 2ch is 2 columns but 1 row, and 3ch rounds to 2 rows.
		await ring(-2, ['', '  ┌──────┐', '  │      │', '  │  ab  │', '  │      │', '  └──────┘', '']);
		await ring(-3, ['', '', '   ┌────┐', '   │ ab │', '   └────┘', '', '']);
		// Past the middle the ring stops shrinking, rather than turn inside out.
		await ring(-6, ['', '', '     ┌┐', '     ││', '     └┘', '', '']);
		await ring(-12, ['', '', '     ┌┐', '     ││', '     └┘', '', '']);
	});

	it('draws one cell for the default medium width and for thick', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 6 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: solid">a</span></div>' +
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: thick solid">b</span></div>';

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual([' ┌─┐', ' │a│', ' └─┘', ' ┌─┐', ' │b│', ' └─┘']);
	});

	it('takes the element color for the initial outline-color, and follows it', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch"><span style="display: flex; outline: 1px solid; color: rgb(0 255 0)">ab</span></div>';
		const span = document.querySelector('span')!;

		await expect.poll(() => terminal.getCell(0, 1).fg).toEqual({ r: 0, g: 255, b: 0 });
		span.setAttribute('style', 'display: flex; outline: 1px solid; color: rgb(0 0 255)');
		await expect.poll(() => terminal.getCell(0, 1).fg).toEqual({ r: 0, g: 0, b: 255 });
	});

	it('draws nothing for a zero width, a transparent color or outline-style hidden', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 9 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.innerHTML = [
			'outline: 0 solid',
			'outline: 1px solid transparent',
			'outline: 1px hidden',
		]
			.map(
				(style) =>
					`<div style="padding: 1lh 2ch"><span style="display: flex; ${style}">ab</span></div>`,
			)
			.join('');

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual(['', '  ab', '', '', '  ab', '', '', '  ab', '']);
	});

	it('is clipped by an ancestor that clips its overflow', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="overflow: hidden; height: 1lh"><span style="display: flex; outline: 1px solid">ab</span></div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['ab', '', '']);
	});

	it('still rings an element that clips its own overflow', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch"><span style="display: flex; overflow: hidden; outline: 1px solid">ab</span></div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual([' ┌──┐', ' │ab│', ' └──┘']);
	});

	it('lets a click through the ring to what is under it', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 2ch; gap: 1ch"><span style="display: flex; outline: 1px solid">ab</span><span id="next" style="display: flex">cd</span></div>';
		const clicks: string[] = [];
		document.addEventListener('click', (event) =>
			clicks.push((event.target as Element).id || (event.target as Element).localName),
		);
		await expect.poll(() => terminal.screen.getLines()).toEqual([' ┌──┐', ' │ab│cd', ' └──┘']);

		// The ring's right side sits on the cell before `cd`: a press there reaches the div under it, not the span.
		terminal.type('\x1b[<0;5;2M\x1b[<0;5;2m');
		terminal.type('\x1b[<0;6;2M\x1b[<0;6;2m');
		await expect.poll(() => clicks).toEqual(['div', 'next']);
	});
});
