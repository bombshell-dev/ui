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

	/** Counts the frames the UI writes from now on. */
	function countFrames(output: { write: (...args: never[]) => boolean }): {
		readonly count: number;
	} {
		const counter = { count: 0 };
		const write = output.write.bind(output);
		output.write = ((...args: never[]) => {
			counter.count++;
			return write(...args);
		}) as typeof output.write;
		return counter;
	}

	it('stops painting once an animation ends, and paints at most 60 times a second while it runs', async () => {
		await using ui = await createTestUI({ cols: 4, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@keyframes shift { from { color: rgb(255 0 0) } to { color: rgb(0 0 255) } }
			span { display: flex; color: rgb(0 0 255) }
			span.on { animation: shift 300ms linear }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<span>A</span>';
		await expect.poll(() => terminal.getCell(0, 0).fg).toEqual(blue);

		const frames = countFrames(terminal.output as never);
		const start = performance.now();
		document.querySelector('span')!.classList.add('on');
		await expect.poll(() => terminal.getCell(0, 0).fg).not.toEqual(blue);
		await expect.poll(() => terminal.getCell(0, 0).fg, { timeout: 2000 }).toEqual(blue);
		const elapsed = performance.now() - start;
		expect(frames.count).toBeGreaterThan(3);
		// One frame per 1000/60 ms, give or take the first and last.
		expect(frames.count).toBeLessThanOrEqual(Math.ceil(elapsed / (1000 / 60)) + 2);

		const settled = frames.count;
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(frames.count).toBe(settled);
	});

	it('paints nothing for a paused animation', async () => {
		await using ui = await createTestUI({ cols: 4, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@keyframes shift { from { color: rgb(255 0 0) } to { color: rgb(0 0 255) } }
			span { display: flex; animation: shift 300ms linear infinite paused }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<span>A</span>';
		await expect.poll(() => terminal.getCell(0, 0).fg).toEqual(red);

		const frames = countFrames(terminal.output as never);
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(frames.count).toBe(0);
	});

	it('stops promptly when disposed during an infinite animation', async () => {
		const ui = await createTestUI({ cols: 4, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@keyframes shift { from { color: rgb(255 0 0) } to { color: rgb(0 0 255) } }
			span { display: flex; animation: shift 300ms linear infinite }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<span>A</span>';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['A']);

		const start = performance.now();
		await ui[Symbol.asyncDispose]();
		expect(performance.now() - start).toBeLessThan(500);
		const frames = countFrames(terminal.output as never);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(frames.count).toBe(0);
	});
});
