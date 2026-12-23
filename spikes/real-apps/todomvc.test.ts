/**
 * Drives TodoMVC (tastejs/todomvc, unmodified) through the spec's basic flows in a terminal.
 * Each step records what happened instead of failing, so one run shows every break.
 */
import { appendFileSync } from 'node:fs';
import { afterAll, describe, it } from 'vitest';
import { describeError, loadApp, type AppRun } from './harness.ts';

const APPS = new URL('./.apps/todomvc/examples/', import.meta.url).pathname;
const REPORT = process.env.OUT ?? new URL('./.bundles/todomvc.report.txt', import.meta.url).pathname;
const report: string[] = [];
afterAll(() => appendFileSync(REPORT, report.join('\n') + '\n'));

for (const name of ['preact', 'react']) {
	describe(`todomvc-${name}`, () => {
		it('runs the basic flows', async () => {
			const log = (line: string) => report.push(`[${name}] ${line}`);
			const html = `${APPS}${name}/public/index.html`;

			{
				await using bare = await loadApp({ name: `todomvc-${name}`, html });
				log(`bare load errors: ${bare.errors.map(describeError).join(' | ') || 'none'}`);
			}

			await using run = await loadApp({ name: `todomvc-${name}`, html, stubs: true, cols: 100 });
			const { document } = run.ui;
			const q = <T = any>(selector: string) => document.querySelector(selector) as T;
			const shot = (label: string) => log(`screen after ${label}:\n${indent(run.screen())}`);
			log(`stubbed load errors: ${run.errors.map(describeError).join(' | ') || 'none'}`);
			shot('load');
			log(`at load with no todos: footer hidden attr=${q('.footer')?.hasAttribute('hidden')}, main hidden attr=${q('.main')?.hasAttribute('hidden')}, 'hidden' in element=${'hidden' in (q('.footer') ?? {})}`);

			const input = q('.new-todo');
			log(`new-todo exists: ${!!input}; autofocused: ${document.activeElement === input}`);
			if (document.activeElement !== input) {
				const at = run.find('What needs to be done');
				if (at) await run.click(at.col, at.row);
				log(`focused after clicking it: ${document.activeElement === input}`);
			}

			await run.type('buy milk');
			log(`input value after typing: ${JSON.stringify(input?.value)}`);
			await run.type('\r');
			await run.type('walk dog\r');
			const items = () => [...document.querySelectorAll('.todo-list li')].map((li: any) => li.textContent);
			log(`items after Enter: ${JSON.stringify(items())}`);
			log(`count: ${JSON.stringify(q('.todo-count')?.textContent)}`);
			log(`footer hidden attr: ${q('.footer')?.hasAttribute('hidden')}, hidden prop: ${q('.footer')?.hidden}`);
			shot('adding two todos');

			// Toggle the first todo through its checkbox, as a user clicks it.
			const toggle = q('.todo-list li .toggle');
			const box = toggle && boxOf(run, '□buy');
			if (box) await run.click(box.col, box.row);
			log(`clicked checkbox at ${JSON.stringify(box)}: first li class=${JSON.stringify(q('.todo-list li')?.className)}, checked=${toggle?.checked}`);
			log(`count: ${JSON.stringify(q('.todo-count')?.textContent)}`);

			// Filters are plain links to #/active: a click should navigate the hash.
			const active = run.find('Active');
			if (active) await run.click(active.col, active.row);
			log(`clicked "Active" link: location.hash=${JSON.stringify((globalThis as any).location?.hash)}, items=${JSON.stringify(items())}`);
			(globalThis as any).location.hash = '#/active';
			await run.settle();
			log(`after setting location.hash by hand: items=${JSON.stringify(items())}, selected=${JSON.stringify(q('.filters .selected')?.textContent)}`);
			(globalThis as any).location.hash = '#/';
			await run.settle();

			// Double-click a label to edit it.
			const label = run.find('walk dog');
			if (label) {
				await run.click(label.col, label.row);
				await run.click(label.col, label.row);
			}
			const edit = q('.todo-list li .edit');
			log(`double-clicked label: editing input=${!!edit}, focused=${!!edit && document.activeElement === edit}`);
			if (!edit) {
				const target = [...document.querySelectorAll('.todo-list li label')].find((l: any) => l.textContent === 'walk dog') as any;
				target?.dispatchEvent(new (globalThis as any).MouseEvent('dblclick', { bubbles: true }));
				await run.settle();
				const editByHand = q('.todo-list li .edit');
				log(`after a synthetic dblclick: editing input=${!!editByHand}, focused=${!!editByHand && document.activeElement === editByHand}, value=${JSON.stringify(editByHand?.value)}, selectionStart=${editByHand?.selectionStart}`);
			}
			if (q('.todo-list li .edit')) {
				await run.type(' now\r');
				log(`after typing " now" + Enter: items=${JSON.stringify(items())}`);
			}

			// The destroy button is empty: in a browser CSS gives it a × glyph.
			const destroy = q('.todo-list li .destroy');
			log(`destroy button text=${JSON.stringify(destroy?.textContent)}, aria-label=${JSON.stringify(destroy?.getAttribute('aria-label'))}`);

			// toggle-all is the first mark on screen.
			const all = run.find('□Toggle');
			if (all) await run.click(all.col, all.row);
			log(`clicked toggle-all: checked=${q('.toggle-all')?.checked}, count=${JSON.stringify(q('.todo-count')?.textContent)}`);
			if (all) await run.click(all.col, all.row);

			const clear = run.find('Clear completed');
			if (clear) await run.click(clear.col, clear.row);
			log(`clicked "Clear completed": items=${JSON.stringify(items())}`);
			shot('the flows');
			log(`errors during flows: ${run.errors.map(describeError).join(' | ') || 'none'}`);
			log(`console: ${run.logs.join(' | ') || 'none'}`);
			log(`stubbed globals read: ${JSON.stringify(Object.fromEntries(run.reads))}`);
		});
	});
}

function boxOf(run: AppRun, mark: string) {
	return run.find(mark);
}

function indent(text: string) {
	return text.split('\n').map((line) => `    |${line}`).join('\n');
}
