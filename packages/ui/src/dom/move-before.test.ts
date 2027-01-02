import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { CSSStyleSheet } from '../css/style-sheet.ts';
import type { HTMLElement } from '../dom.ts';
import type { MutationRecord } from './mutation-observer.ts';

async function setup(css: string, html: string) {
	const ui = await createTestUI({ cols: 8, rows: 2 });
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	ui.document.adoptedStyleSheets = [sheet];
	ui.document.body!.innerHTML = html;
	return ui;
}

describe('moveBefore', () => {
	it('moves a node with one removal and one insertion record', async () => {
		await using ui = await setup(
			'',
			'<div id="a"><p id="x"></p><p id="y"></p></div><div id="b"><p id="z"></p></div>',
		);
		const { document } = ui;
		const [a, b, x, z] = ['a', 'b', 'x', 'z'].map((id) => document.getElementById(id)!);
		const records: MutationRecord[] = [];
		const observer = new (ui.window as any).MutationObserver((list: MutationRecord[]) =>
			records.push(...list),
		);
		observer.observe(document.body, { childList: true, subtree: true });
		b!.moveBefore(x!, z!);
		expect([...a!.children].map((child) => child.id)).toEqual(['y']);
		expect([...b!.children].map((child) => child.id)).toEqual(['x', 'z']);
		await Promise.resolve();
		expect(
			records.map((record) => [
				record.target,
				record.removedNodes.length,
				record.addedNodes.length,
			]),
		).toEqual([
			[a, 1, 0],
			[b, 0, 1],
		]);
	});

	it('throws as the DOM standard says', async () => {
		await using ui = await setup('', '<div id="a"><p id="x"></p></div><div id="b"></div>');
		const { document } = ui;
		const [a, b, x] = ['a', 'b', 'x'].map((id) => document.getElementById(id)!);
		expect(() => x!.moveBefore(a!, null)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		expect(() => b!.moveBefore(x!, a!)).toThrow(expect.objectContaining({ name: 'NotFoundError' }));
		expect(() => b!.moveBefore(document.createElement('p'), null)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		expect(() => b!.moveBefore(document.createDocumentFragment(), null)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		expect(x!.parentNode).toBe(a);
	});

	it('keeps focus on the moved element', async () => {
		await using ui = await setup(
			'',
			'<div id="a"><button id="x">x</button></div><div id="b"></div>',
		);
		const { document } = ui;
		const x = document.getElementById('x') as HTMLElement;
		x.focus();
		const blurs: string[] = [];
		x.addEventListener('blur', () => blurs.push('blur'));
		document.getElementById('b')!.moveBefore(x, null);
		expect(document.activeElement).toBe(x);
		expect(blurs).toEqual([]);
		expect(document.getElementById('b')!.matches(':focus-within')).toBe(true);
		expect(document.getElementById('a')!.matches(':focus-within')).toBe(false);
	});

	it('keeps a CSS animation running, where removing and inserting restarts it', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#x { animation: blink 10s }`,
			'<div id="a"><span id="x">x</span></div><div id="b"></div>',
		);
		const { document } = ui;
		const x = document.getElementById('x')!;
		const b = document.getElementById('b')!;
		const log: string[] = [];
		for (const type of ['animationstart', 'animationcancel']) {
			document.addEventListener(type, () => log.push(type));
		}
		await expect.poll(() => log, { timeout: 2000 }).toEqual(['animationstart']);
		const [animation] = x.getAnimations();
		b.moveBefore(x, null);
		expect(x.getAnimations()[0]).toBe(animation);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(log).toEqual(['animationstart']);

		b.appendChild(x);
		await expect
			.poll(() => log, { timeout: 2000 })
			.toEqual(['animationstart', 'animationcancel', 'animationstart']);
		expect(x.getAnimations()[0]).not.toBe(animation);
	});
});
