import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';

const lines = (ui: Awaited<ReturnType<typeof createTestUI>>) => () =>
	ui.terminal.screen.getLines().map((line) => line.trimEnd());

describe.runIf(process.env.UI_ENGINE)('merged engine', () => {
	it('lays out a grid from a style attribute', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		ui.document.body!.innerHTML =
			'<div style="display: grid; grid-template-columns: 4px 3px 2px"><i>a</i><i>b</i><i>c</i><i>d</i><i>e</i></div>';
		await expect.poll(lines(ui)).toEqual(['a   b  c', 'd   e', '']);
	});

	it('lays out a page as a browser does', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4, layout: 'css' });
		ui.document.body!.innerHTML =
			'<div>one <b>two</b></div><table style="border-spacing: 8px 0"><tr><td>a<td>b</tr><tr><td>long<td>c</tr></table>';
		await expect.poll(lines(ui)).toEqual(['one two', ' a    b', ' long c', '']);
	});

	it('follows changes to the style attribute', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { body } = ui.document;
		body!.innerHTML = '<div><i>a</i><i>b</i></div>';
		await expect.poll(lines(ui)).toEqual(['ab', '']);
		const box = body!.firstElementChild!;
		box.setAttribute('style', 'display: grid');
		await expect.poll(lines(ui)).toEqual(['a', 'b']);
		box.setAttribute('style', 'display: grid; grid-template-columns: 3px 1px');
		await expect.poll(lines(ui)).toEqual(['a  b', '']);
		box.removeAttribute('style');
		await expect.poll(lines(ui)).toEqual(['ab', '']);
	});

	it('follows changes to element.style', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { body } = ui.document;
		body!.innerHTML = '<div>a</div><div>b</div>';
		await expect.poll(lines(ui)).toEqual(['ab', '']);
		body!.style.gap = '2px';
		await expect.poll(lines(ui)).toEqual(['a  b', '']);
		body!.style.flexDirection = 'column';
		body!.style.gap = '';
		await expect.poll(lines(ui)).toEqual(['a', 'b']);
	});
});
