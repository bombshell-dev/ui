import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import type { HTMLInputElement } from '@clack/ui';
import { mount, type AppProps } from './app.ts';

const props: AppProps = {
	tasks: [
		{ id: 1, text: 'render with preact', done: true },
		{ id: 2, text: 'type into an input', done: false },
	],
	notes: 'hello',
};

async function setup(initial: AppProps = props) {
	const ui = await createTestUI({ cols: 40, rows: 16 });
	const { document } = ui;
	const root = document.createElement('div');
	document.documentElement!.appendChild(root);
	const unmount = mount(root, initial);

	return {
		...ui,
		root,
		unmount,
		lines: () => ui.terminal.screen.getLines().map((line) => line.trimEnd()),
		query<T>(selector: string): T {
			return root.querySelector(selector) as T;
		},
		async [Symbol.asyncDispose]() {
			unmount();
			await ui[Symbol.asyncDispose]();
		},
	} satisfies TestUI & Record<string, unknown>;
}

/** The draft row: a label, the padded 20-cell input showing `value`, and the add button. */
function draftRow(value: string): string {
	return `new    ${value.padEnd(20)}   \uf067 add`;
}

const EMPTY_DRAFT = draftRow('what needs doing?');

describe('preact example', () => {
	it('mounts, styles, and paints the initial tree', async () => {
		await using ui = await setup();

		await expect
			.poll(ui.lines, { timeout: 2000 })
			.toEqual([
				'tasks · 1 left',
				'',
				EMPTY_DRAFT,
				'',
				'show   all   active   done',
				'',
				'      ■ render with preact',
				'      □ type into an input',
				'',
				'notes  hello',
				'                           ◢',
				'      5 chars',
				'',
				'move the mouse',
				'',
				'',
			]);
	});

	it('types a task through the terminal and adds it with Enter', async () => {
		await using ui = await setup();
		const draft = ui.query<HTMLInputElement>('input[name=draft]');

		ui.terminal.press('Tab');
		await expect.poll(() => ui.document.activeElement).toBe(draft);

		ui.terminal.type('ship it');
		await expect.poll(ui.lines).toContain(draftRow('ship it'));

		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain('      □ ship it');
		expect(ui.lines()).toContain('tasks · 2 left');
		expect(ui.lines()).toContain(EMPTY_DRAFT);
		expect(draft.value).toBe('');
	});

	it('toggles a row and adds a task with the mouse', async () => {
		await using ui = await setup();
		// SGR mouse reports are 1-based: press then release at the same cell.
		const click = (x: number, y: number): void =>
			ui.terminal.type(`\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`);

		// Hit testing uses the last painted frame, so wait for the first one.
		await expect.poll(ui.lines).toContain('      □ type into an input');
		click(8, 7);
		await expect.poll(ui.lines).toContain('      ■ type into an input');
		expect(ui.lines()).toContain('tasks · 0 left');
		expect(ui.lines()).toContain('button 0 down 8,7');

		ui.terminal.press('Tab');
		ui.terminal.type('by mouse');
		await expect.poll(ui.lines).toContain(draftRow('by mouse'));
		click(31, 2);
		await expect.poll(ui.lines).toContain('      □ by mouse');
		// The filter tabs are buttons too: showing only finished tasks hides the new one.
		click(23, 4);
		await expect.poll(ui.lines).not.toContain('      □ by mouse');
		expect(ui.lines()).toContain('      ■ type into an input');
	});

	it('underlines the task under the pointer', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      □ type into an input');
		const row = ui.lines().indexOf('      □ type into an input');

		// A motion report with no button held, over the task's text.
		ui.terminal.type(`\x1b[<35;10;${row + 1}M`);
		await expect.poll(() => ui.terminal.getCell(row, 8).underline).toBe('single');
		expect(ui.terminal.getCell(row, 6).underline).toBeFalsy();

		ui.terminal.type(`\x1b[<35;40;${row + 1}M`);
		await expect.poll(() => ui.terminal.getCell(row, 8).underline).toBeFalsy();
	});

	it('rules the selected tab and the hovered field, and strikes out done tasks', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const done = ui.lines().indexOf('      ■ render with preact');
		const draft = ui.lines().indexOf(EMPTY_DRAFT);

		// The selected tab's rule spans its padding; the others have none.
		for (const col of [6, 8, 10]) {
			expect(ui.terminal.getCell(tabs, col).underline).toBe('single');
		}
		expect(ui.terminal.getCell(tabs, 14).underline).toBeFalsy();
		expect(ui.terminal.getCell(done, 8).strikethrough).toBe(true);

		expect(ui.terminal.getCell(draft, 26).underline).toBeFalsy();
		ui.terminal.type(`\x1b[<35;10;${draft + 1}M`);
		// The rule runs under the whole field, past the placeholder text.
		await expect.poll(() => ui.terminal.getCell(draft, 26).underline).toBe('single');
		expect(ui.terminal.getCell(draft, 8).underline).toBe('single');
	});

	it('tracks the pointer over blank cells outside the app', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('move the mouse');

		// A motion report with no button held, at the bottom-right cell of the 40x10 terminal.
		ui.terminal.type('\x1b[<35;40;10M');
		await expect.poll(ui.lines).toContain('pointer 39,9');
	});
});
