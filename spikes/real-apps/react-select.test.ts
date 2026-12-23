/** Drives react-select's README example: open the menu, pick with the keyboard, filter by typing. */
import { appendFileSync } from 'node:fs';
import { afterAll, it } from 'vitest';
import { describeError, loadApp } from './harness.ts';

const HTML = new URL('./.apps/react-select-readme/public/index.html', import.meta.url).pathname;
const REPORT = process.env.OUT ?? new URL('./.bundles/react-select.report.txt', import.meta.url).pathname;
const report: string[] = [];
afterAll(() => appendFileSync(REPORT, report.join('\n') + '\n'));
const log = (line: string) => report.push(`[react-select] ${line}`);

it('opens, filters and selects', async () => {
	{
		await using bare = await loadApp({ name: 'react-select', html: HTML });
		log(`bare load errors: ${bare.errors.map(describeError).join(' | ') || 'none'}`);
	}
	await using run = await loadApp({ name: 'react-select', html: HTML, stubs: true });
	const { document } = run.ui;
	log(`stubbed load errors: ${run.errors.map(describeError).join(' | ') || 'none'}`);
	log(`screen at load:\n${indent(run.screen())}`);
	const head = document.head;
	log(`<style> elements emotion inserted: ${document.querySelectorAll('style').length} (in head: ${head?.querySelectorAll('style').length}), sheet API: ${typeof (document.querySelector('style') as any)?.sheet}`);
	const input = document.querySelector('input') as any;
	log(`input: ${input?.outerHTML?.slice(0, 200)}`);

	const at = run.find('Select...');
	if (at) await run.click(at.col, at.row);
	log(`clicked placeholder at ${JSON.stringify(at)}: focused input=${document.activeElement === input}, menu open=${!!document.querySelector('[id$=-listbox]')}`);
	if (document.activeElement !== input) {
		input?.focus();
		await run.settle();
		log(`after input.focus(): focused=${document.activeElement === input}`);
	}
	await run.type('\x1b[B');
	log(`ArrowDown: menu open=${!!document.querySelector('[id$=-listbox]')}, options=${JSON.stringify([...document.querySelectorAll('[id*=-option-]')].map((o: any) => o.textContent))}`);
	log(`screen with menu:\n${indent(run.screen())}`);
	await run.type('van');
	log(`typed "van": input value=${JSON.stringify(input?.value)}, options=${JSON.stringify([...document.querySelectorAll('[id*=-option-]')].map((o: any) => o.textContent))}`);
	await run.type('\r');
	log(`Enter: single value=${JSON.stringify(document.querySelector('[class*=singleValue]')?.textContent)}, screen first line=${JSON.stringify(run.lines()[0])}`);

	// Mouse: open with a click, then click an option.
	const control = run.find('Vanilla');
	if (control) await run.click(control.col, control.row);
	await run.settle();
	const choc = run.find('Chocolate');
	log(`clicked the control: menu open=${!!document.querySelector('[id$=-listbox]')}, Chocolate on screen at ${JSON.stringify(choc)}`);
	if (choc) await run.click(choc.col, choc.row);
	log(`clicked Chocolate: single value=${JSON.stringify(document.querySelector('[class*=singleValue]')?.textContent)}`);
	log(`final screen:\n${indent(run.screen())}`);
	log(`errors: ${run.errors.map(describeError).join(' | ') || 'none'}; console: ${run.logs.join(' | ').slice(0, 600) || 'none'}`);
	log(`stubbed globals read: ${JSON.stringify(Object.fromEntries(run.reads))}`);
});

function indent(text: string) {
	return text.split('\n').map((line) => `    |${line}`).join('\n');
}
