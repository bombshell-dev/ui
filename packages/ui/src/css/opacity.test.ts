import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';

/** The terminal reporting its text color (OSC 10) and background (OSC 11). */
const THEME = '\x1b]10;rgb:ffff/ffff/ffff\x1b\\\x1b]11;rgb:0000/0000/0000\x1b\\';

describe('opacity', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('blends a box, and the text it inherits its color from, over what is beneath', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000; color: #ff0000"><div id="box" style="background-color: #ffffff; opacity: 50%">ab</div></div>';

		await expect.poll(() => terminal.getCell(0, 0).bg).toEqual({ r: 128, g: 128, b: 128 });
		// Red at half strength over the box's own half-strength white.
		expect(terminal.getCell(0, 0).fg).toEqual({ r: 192, g: 64, b: 64 });
		expect(terminal.screen.getLines()).toEqual(['ab']);
	});

	it('draws nothing at all at an opacity of 0, but keeps its space', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000; color: #ffffff"><div style="background-color: #ffffff; opacity: 0">ab</div>cd</div>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['  cd']);
		expect(terminal.getCell(0, 0).bg).toEqual({ r: 0, g: 0, b: 0 });
	});

	it("multiplies a box's opacity by its ancestors'", async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000"><div style="opacity: 0.5"><div style="background-color: #ffffff; opacity: 0.5">ab</div></div></div>';

		await expect.poll(() => terminal.getCell(0, 0).bg).toEqual({ r: 64, g: 64, b: 64 });
	});

	it('fades borders, in their own color and in the text color', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000; color: #ffffff"><div style="border: 8px solid #ff0000; opacity: 0.5">a</div><div style="border: 8px solid; opacity: 0.5">b</div></div>';

		await expect.poll(() => terminal.getCell(0, 0).fg).toEqual({ r: 128, g: 0, b: 0 });
		expect(terminal.getCell(0, 3).fg).toEqual({ r: 128, g: 128, b: 128 });
	});

	it('fades an inline element on its own', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000; color: #ffffff">a<span style="opacity: 0.5">b</span></div>';

		await expect.poll(() => terminal.getCell(0, 1).fg).toEqual({ r: 128, g: 128, b: 128 });
		expect(terminal.getCell(0, 0).fg).toEqual({ r: 255, g: 255, b: 255 });
	});

	it('repaints what a box holds when its opacity changes', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="background-color: #000000"><div id="group"><div style="background-color: #ffffff">ab</div></div></div>';
		const group = document.getElementById('group')!;

		await expect.poll(() => terminal.getCell(0, 0).bg).toEqual({ r: 255, g: 255, b: 255 });
		group.style.opacity = '0.5';
		await expect.poll(() => terminal.getCell(0, 0).bg).toEqual({ r: 128, g: 128, b: 128 });
		group.style.opacity = '';
		await expect.poll(() => terminal.getCell(0, 0).bg).toEqual({ r: 255, g: 255, b: 255 });
	});

	it("draws the terminal's text color faint until the terminal reports it", async () => {
		await using ui = await createTestUI({ cols: 8, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<div style="opacity: 0.5">ab</div>';

		await expect.poll(() => terminal.getCell(0, 0).dim).toBe(true);
		expect(terminal.getCell(0, 0).fg).toBeNull();

		terminal.input.write(THEME);
		// Once reported, the text blends over the reported background instead.
		await expect.poll(() => terminal.getCell(0, 0).fg).toEqual({ r: 128, g: 128, b: 128 });
		expect(terminal.getCell(0, 0).dim).toBe(false);
	});
});
