import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { CSSStyleSheet } from '../css/style-sheet.ts';

const red = { r: 255, g: 0, b: 0 };
const blue = { r: 0, g: 0, b: 255 };

describe('CSS animations', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('plays @keyframes without anything else asking for a frame', async () => {
		await using ui = await createTestUI({ cols: 4, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@keyframes shift { from { color: rgb(255 0 0) } to { color: rgb(0 0 255) } }
			span { display: flex; color: rgb(0 0 255); animation: shift 300ms linear }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<span>A</span>';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['A']);
		const colors = new Set<string>();
		await expect
			.poll(
				() => {
					const fg = terminal.getCell(0, 0).fg;
					colors.add(JSON.stringify(fg));
					return fg;
				},
				{ interval: 5, timeout: 2000 },
			)
			.toEqual(blue);
		// It passed through colors between the two, not only the ends.
		const between = [...colors].filter(
			(color) => color !== JSON.stringify(red) && color !== JSON.stringify(blue),
		);
		expect(between.length).toBeGreaterThan(0);
	});

	it('runs a transition that a state change starts', async () => {
		await using ui = await createTestUI({ cols: 4, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			span { display: flex; color: rgb(255 0 0); transition: color 200ms linear }
			span.on { color: rgb(0 0 255) }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<span>A</span>';
		await expect.poll(() => terminal.getCell(0, 0).fg).toEqual(red);

		document.querySelector('span')!.classList.add('on');
		await expect.poll(() => terminal.getCell(0, 0).fg, { timeout: 2000 }).toEqual(blue);
	});
});
