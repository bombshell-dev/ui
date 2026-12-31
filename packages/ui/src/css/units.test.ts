import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { computedStyle } from './style-document.ts';
import { CSSStyleSheet } from './style-sheet.ts';

// A cell is 8px across and 16px down, as bombshell-dev/tty#201 sets it.
describe('CSS lengths in cells', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('makes 1ch a column and 1lh, 1em and 1rem a row', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 6 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="padding: 1lh 1ch">a</div><div style="padding: 1em 2ch 0 0">b</div><div style="padding-top: 1rem">c</div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['', ' a b  c', '', '', '', '']);
		expect(computedStyle(document.body!).getPropertyValue('line-height')).toBe('1');
	});

	it('takes whole cells of padding and gap, rounding half a cell down', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 3 });
		const { document, terminal } = ui;
		// 4px is half a column, 12px a column and a half, 20px two and a half; 24px is a row and a half.
		document.body!.innerHTML =
			'<div style="gap: 12px; padding-left: 4px; padding-top: 24px"><span>a</span><span>b</span></div>' +
			'<div style="padding-left: 20px">c</div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['     c', 'a b', '']);
	});

	it('sizes boxes in fractions of a cell, and reads 1px as an eighth of a column', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.innerHTML =
			'<div style="width: 3ch; height: 2lh; background-color: rgb(0 0 255)"></div>' +
			'<div style="width: 24px; height: 1px">x</div>';

		await expect.poll(() => terminal.getCell(1, 2).bg).toMatchObject({ r: 0, g: 0, b: 255 });
		expect(terminal.getCell(1, 3).bg).not.toMatchObject({ r: 0, g: 0, b: 255 });
		expect(terminal.getCell(2, 0).bg).not.toMatchObject({ r: 0, g: 0, b: 255 });
		expect(terminal.screen.getLines()[2]).toBe('x');
	});

	it('gives media queries, viewport units and innerWidth the viewport in px, and follows a resize', async () => {
		await using ui = await createTestUI({ cols: 80, rows: 24 });
		const { document, window, terminal } = ui;
		expect([window.innerWidth, window.innerHeight]).toEqual([640, 384]);
		const wide = window.matchMedia('(min-width: 600px)');
		expect(wide.matches).toBe(true);
		const sheet = new CSSStyleSheet();
		sheet.replaceSync('@media (max-width: 400px) { p { color: rgb(255 0 0) } }');
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<div style="width: 25vw">a</div><p>b</p>';
		const div = document.querySelector('div')!;
		expect(computedStyle(div).usedLength('width')).toBe(160);

		const resizes: number[] = [];
		window.addEventListener('resize', () => resizes.push(window.innerWidth));
		terminal.resize(40, 10);
		await expect.poll(() => window.innerWidth).toBe(320);
		expect(window.innerHeight).toBe(160);
		expect(resizes).toEqual([320]);
		expect(wide.matches).toBe(false);
		expect(computedStyle(div).usedLength('width')).toBe(80);
		expect(computedStyle(document.querySelector('p')!).getPropertyValue('color')).toBe(
			'rgb(255, 0, 0)',
		);
	});
});
