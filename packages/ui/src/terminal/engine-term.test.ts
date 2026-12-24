import { describe, expect, it } from 'vitest';
import type { Element, HTMLInputElement } from '../dom.ts';
import { createTestUI } from '../../test/ui.ts';

const lines = (ui: Awaited<ReturnType<typeof createTestUI>>) => () =>
	ui.terminal.screen.getLines().map((line) => line.trimEnd());

const styleOf = (element: Element) => element.style as unknown as Record<string, string>;

describe.runIf(process.env.UI_ENGINE)('merged engine', () => {
	it('lays out a page as a browser does', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4, layout: 'css' });
		ui.document.body!.innerHTML =
			'<div>one <b>two</b></div><table style="border-spacing: 1ch 0"><tr><td>a<td>b</tr><tr><td>long<td>c</tr></table>';
		await expect.poll(lines(ui)).toEqual(['one two', ' a    b', ' long c', '']);
	});

	it('draws what follows body, over the background body gives the whole screen', async () => {
		await using ui = await createTestUI({ cols: 6, rows: 3, layout: 'css' });
		const { body, documentElement } = ui.document;
		body!.append('a');
		documentElement!.append('b');
		styleOf(body!).backgroundColor = 'rgb(0 0 255)';
		await expect.poll(lines(ui)).toEqual(['a', 'b', '']);
		expect(ui.terminal.getCell(2, 5).bg).toMatchObject({ r: 0, g: 0, b: 255 });
	});

	it('follows changes to the style attribute', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2, layout: 'css' });
		const { body } = ui.document;
		body!.innerHTML = '<div><i>a</i><i>b</i></div>';
		await expect.poll(lines(ui)).toEqual(['ab', '']);
		const box = body!.firstElementChild!;
		box.setAttribute('style', 'display: grid');
		await expect.poll(lines(ui)).toEqual(['a', 'b']);
		box.setAttribute('style', 'display: grid; grid-template-columns: 3ch 1ch');
		await expect.poll(lines(ui)).toEqual(['a  b', '']);
		box.removeAttribute('style');
		await expect.poll(lines(ui)).toEqual(['ab', '']);
	});

	it('follows changes to element.style', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3, layout: 'css' });
		const { body } = ui.document;
		body!.innerHTML = '<div>a</div><div>b</div>';
		const style = styleOf(body!);
		await expect.poll(lines(ui)).toEqual(['a', 'b', '']);
		style.display = 'grid';
		style.gridTemplateColumns = 'auto 1fr';
		style.gap = '1lh 2ch';
		await expect.poll(lines(ui)).toEqual(['a  b', '', '']);
		style.gridTemplateColumns = '';
		await expect.poll(lines(ui)).toEqual(['a', '', 'b']);
		style.cssText = '';
		await expect.poll(lines(ui)).toEqual(['a', 'b', '']);
	});

	it('takes any CSS in element.style', async () => {
		await using ui = await createTestUI({ layout: 'css' });
		const { style } = ui.document.body!;
		const values = styleOf(ui.document.body!);
		values.padding = '1lh 2ch';
		expect(values.paddingLeft).toBe('2ch');
		expect(values['padding-top']).toBe('1lh');
		style.setProperty('padding-left', '10%', 'important');
		expect(values.padding).toBe('');
		expect(style.getPropertyPriority('padding-left')).toBe('important');
		style.setProperty('--Accent', 'teal');
		expect(style.getPropertyValue('--Accent')).toBe('teal');
		values.display = 'inline-grid';
		values.display = 'nonsense';
		values.display = 'flex; color: red';
		expect(values.display).toBe('inline-grid');
		expect(style.removeProperty('padding')).toBe('');
		expect(style.cssText).toBe('--Accent: teal; display: inline-grid;');
	});

	it('keeps what an element declared in a document that takes only a subset', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2, layout: 'css' });
		const { document } = ui;
		const template = document.createElement('template');
		template.innerHTML =
			'<div style="display: grid; grid-template-columns: 3ch 1ch"><i>a</i><i>b</i></div>';
		document.body!.append((template as unknown as { content: Element }).content);
		await expect.poll(lines(ui)).toEqual(['a  b', '']);
		expect(styleOf(document.body!.firstElementChild!).display).toBe('grid');
	});

	it('takes its style sheets from style elements, in tree order', async () => {
		await using ui = await createTestUI({ cols: 6, rows: 2, layout: 'css' });
		const { document } = ui;
		document.head!.innerHTML = '<style>p::before { content: "a" }</style>';
		document.body!.innerHTML = '<p></p>';
		await expect.poll(lines(ui)).toEqual(['a', '']);
		const last = document.createElement('style');
		last.textContent = 'p::before { content: "b" }';
		document.head!.append(last);
		await expect.poll(lines(ui)).toEqual(['b', '']);
		document.head!.prepend(last);
		await expect.poll(lines(ui)).toEqual(['a', '']);
		last.nextSibling!.textContent = 'p::before { content: "c" }';
		await expect.poll(lines(ui)).toEqual(['c', '']);
		(last.nextSibling as Element).remove();
		await expect.poll(lines(ui)).toEqual(['b', '']);
	});

	it('shows what a field holds, with the caret in it', async () => {
		await using ui = await createTestUI({ cols: 30, rows: 2, layout: 'css' });
		const input = ui.document.createElement('input') as HTMLInputElement;
		input.value = 'one';
		ui.document.body!.append(input);
		await expect.poll(lines(ui)).toEqual([' one', '']);
		input.focus();
		ui.terminal.type(' 日x');
		await expect.poll(lines(ui)).toEqual([' one 日 x', '']);
		await expect.poll(() => ui.terminal.cursor).toMatchObject({ x: 8, y: 0, visible: true });
		input.setSelectionRange(1, 1);
		ui.terminal.type('n');
		await expect.poll(() => ui.terminal.cursor).toMatchObject({ x: 3, y: 0 });
		input.blur();
		await expect.poll(() => ui.terminal.cursor.visible).toBe(false);
	});

	it('scrolls a long value to keep the caret in its field', async () => {
		await using ui = await createTestUI({ cols: 10, rows: 1, layout: 'css' });
		const input = ui.document.createElement('input') as HTMLInputElement;
		input.style.setProperty('width', '5ch');
		ui.document.body!.append(input);
		input.focus();
		const caret = () => ui.terminal.cursor.x;
		ui.terminal.type('abcd');
		await expect.poll(lines(ui)).toEqual([' abcd']);
		ui.terminal.type('efg');
		await expect.poll(lines(ui)).toEqual([' defg']);
		expect(caret()).toBe(5);
		input.setSelectionRange(4, 4);
		await expect.poll(caret).toBe(2);
		expect(lines(ui)()).toEqual([' defg']);
		input.setSelectionRange(1, 1);
		await expect.poll(lines(ui)).toEqual([' bcdef']);
		expect(caret()).toBe(1);
		input.blur();
		await expect.poll(lines(ui)).toEqual([' abcde']);
	});

	it('repaints when the terminal reports its colors after the first frame', async () => {
		await using ui = await createTestUI({ cols: 4, rows: 1, layout: 'css' });
		ui.document.body!.innerHTML = '<p style="color: rgb(255 255 255 / 0.5)">hi</p>';
		await expect.poll(lines(ui)).toEqual(['hi']);
		const color = () => ui.terminal.getCell(0, 0).fg;
		ui.terminal.type('\x1b]11;rgb:0000/0000/0000\x1b\\');
		await expect.poll(color).toMatchObject({ r: 128, g: 128, b: 128 });
	});
});
