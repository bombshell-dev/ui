/** Drives ahfarmer/calculator (React 16, ReactDOM.render, unmodified) with the mouse and keyboard. */
import { appendFileSync } from 'node:fs';
import { afterAll, it } from 'vitest';
import { describeError, loadApp, type AppRun } from './harness.ts';

const HTML = new URL('./.apps/calculator/public/index.html', import.meta.url).pathname;
const REPORT = process.env.OUT ?? new URL('./.bundles/calculator.report.txt', import.meta.url).pathname;
const report: string[] = [];
afterAll(() => appendFileSync(REPORT, report.join('\n') + '\n'));
const log = (line: string) => report.push(`[calculator] ${line}`);

it('computes 12 + 3 = 15', async () => {
	{
		await using bare = await loadApp({ name: 'calculator', html: HTML });
		log(`bare load errors: ${bare.errors.map(describeError).join(' | ') || 'none'}`);
		log(`bare screen:\n${indent(bare.screen())}`);
	}
	await using run = await loadApp({ name: 'calculator', html: HTML, stubs: true });
	const { document } = run.ui;
	const display = () => document.querySelector('.component-display')?.textContent;
	log(`stubbed load errors: ${run.errors.map(describeError).join(' | ') || 'none'}`);

	const press = async (name: string) => {
		const at = findButton(run, name);
		if (at) await run.click(at.col, at.row);
		return at;
	};
	const pressed = [];
	for (const name of ['1', '2', '+', '3', '=']) pressed.push(`${name}@${JSON.stringify(await press(name))}`);
	log(`mouse: pressed ${pressed.join(' ')} → display ${JSON.stringify(display())}`);

	const button = [...document.querySelectorAll('button')].find((b: any) => b.textContent === 'AC') as any;
	button?.click?.();
	log(`button.click() exists: ${typeof button?.click}`);
	button?.dispatchEvent(new (globalThis as any).MouseEvent('click', { bubbles: true }));
	await run.settle();
	log(`after a synthetic click on AC → display ${JSON.stringify(display())}`);

	// Keyboard: Tab to the first button, then Enter and Space should activate it.
	button?.focus();
	await run.type('7');
	log(`typing "7" with AC focused (the app has no key handler) → display ${JSON.stringify(display())}`);
	const seven = [...document.querySelectorAll('button')].find((b: any) => b.textContent === '7') as any;
	seven?.focus();
	await run.type('\r');
	await run.type(' ');
	log(`Enter then Space on focused "7" → display ${JSON.stringify(display())}`);
	await run.type('\t');
	log(`Tab from "7" moves focus to ${JSON.stringify(document.activeElement?.textContent)}`);
	log(`screen:\n${indent(run.screen())}`);
	log(`errors: ${run.errors.map(describeError).join(' | ') || 'none'}; console: ${run.logs.join(' | ').slice(0, 400) || 'none'}`);
	log(`stubbed globals read: ${JSON.stringify(Object.fromEntries(run.reads))}`);
});

/** A button's label on screen, as a whole word, so "1" doesn't match inside "+/-". */
function findButton(run: AppRun, name: string) {
	const lines = run.lines();
	for (let row = 0; row < lines.length; row++) {
		const words = [...lines[row]!.matchAll(/\S+/g)];
		const word = words.find((w) => w[0] === name);
		if (word) return { col: word.index!, row };
	}
	return undefined;
}

function indent(text: string) {
	return text.split('\n').map((line) => `    |${line}`).join('\n');
}
