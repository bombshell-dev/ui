import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import { fps } from '../../../packages/ui/src/terminal/frame-clock.ts';
import type { HTMLInputElement } from '@clack/ui';
import { mount, type AppProps } from './app.ts';

const props: AppProps = {
	tasks: [
		{ id: 1, text: 'render with preact', done: true },
		{ id: 2, text: 'type into an input', done: false, completesOn: 'input' },
		{ id: 3, text: 'switch tabs', done: false, completesOn: 'tabs' },
		{ id: 4, text: 'demo @clack/ui', done: false },
	],
};

async function setup(initial: AppProps = props) {
	const ui = await createTestUI({ cols: 64, rows: 16, clock: fps(60), layout: 'css' });
	const { document } = ui;
	const root = document.createElement('div');
	document.body!.appendChild(root);
	const unmount = mount(root, initial);

	return {
		...ui,
		root,
		unmount,
		/** The app's own column, left of the event pane, inside the demo's padding. */
		lines: () =>
			ui.terminal.screen
				.getLines()
				.slice(PAD_Y)
				.map((line) => line.slice(PAD_X, PANE).trimEnd()),
		/** The event pane: the pointer readout, then the log, newest first. */
		pane: () =>
			ui.terminal.screen
				.getLines()
				.map((line) => line.slice(PANE).trimEnd())
				.filter(Boolean),
		/** A cell of the app, counted from inside the demo's padding. */
		cell: (row: number, col: number) => ui.terminal.getCell(row + PAD_Y, col + PAD_X),
		/** Type input whose SGR mouse reports count cells from inside the demo's padding. */
		type: (input: string) =>
			ui.terminal.type(
				input.replace(
					/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g,
					(_, code: string, x: string, y: string, end: string) =>
						`\x1b[<${code};${Number(x) + PAD_X};${Number(y) + PAD_Y}${end}`,
				),
			),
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

/** The demo's padding: one cell above and below, two either side. */
const PAD_X = 2;
const PAD_Y = 1;

/** The column the event pane starts on, right of the app. */
const PANE = 39 + PAD_X;

describe.runIf(process.env.UI_ENGINE)('preact example', () => {
	it('mounts, styles, and paints the initial tree', async () => {
		await using ui = await setup();

		await expect.poll(ui.lines, { timeout: 2000 }).toEqual([
			'tasks · 3 left',
			'',
			EMPTY_DRAFT,
			'',
			'show   all  active  done',
			'',
			// Newest first, with finished tasks at the bottom.
			'      □ demo @clack/ui',
			'      □ switch tabs',
			'      □ type into an input',
			'      ■ render with preact',
			'',
			'',
			'',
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
		// Typing into the input checks off the task that asks for it.
		expect(ui.lines()).toContain('      ■ type into an input');

		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain('      □ ship it');
		expect(ui.lines().indexOf('      □ ship it')).toBe(6);
		expect(ui.lines()).toContain('tasks · 3 left');
		expect(ui.lines()).toContain(EMPTY_DRAFT);
		expect(draft.value).toBe('');
	});

	it('toggles a row and adds a task with the mouse', async () => {
		await using ui = await setup();
		// SGR mouse reports are 1-based: press then release at the same cell.
		const click = (x: number, y: number): void =>
			ui.type(`\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`);

		// Hit testing uses the last painted frame, so wait for the first one.
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
		// A checked-off task sinks below the unfinished ones.
		click(8, 6);
		await expect.poll(ui.lines).toContain('      ■ demo @clack/ui');
		expect(ui.lines().slice(6, 10)).toEqual([
			'      □ switch tabs',
			'      □ type into an input',
			'      ■ demo @clack/ui',
			'      ■ render with preact',
		]);
		expect(ui.lines()).toContain('tasks · 2 left');
		expect(ui.pane()).toEqual([
			// The log reports viewport cells, which count the demo's padding.
			'pointer  10   7',
			'click   10   7',
			'up   0  10   7',
			'down 0  10   7',
		]);

		ui.terminal.press('Tab');
		ui.terminal.type('by mouse');
		await expect.poll(ui.lines).toContain(draftRow('by mouse'));
		click(31, 2);
		await expect.poll(ui.lines).toContain('      □ by mouse');
		// The filter tabs are buttons too: showing only finished tasks hides the new one.
		click(23, 4);
		await expect.poll(ui.lines).not.toContain('      □ by mouse');
		expect(ui.lines()).toContain('      ■ type into an input');
		// Switching tabs checks off the task that asks for it.
		expect(ui.lines()).toContain('      ■ switch tabs');
	});

	it('rules fields and inactive tabs, and strikes out done tasks', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const done = ui.lines().indexOf('      ■ render with preact');
		const draft = ui.lines().indexOf(EMPTY_DRAFT);

		// Inactive tabs sit on a rule that spans their padding; the selected one has none.
		for (const col of [6, 8, 10]) {
			expect(ui.cell(tabs, col).underline).toBeFalsy();
		}
		for (const col of [11, 14, 18, 19, 24]) {
			expect(ui.cell(tabs, col).underline).toBe('single');
		}
		expect(ui.cell(draft, 26).underline).toBe('single');
		expect(ui.cell(done, 8).strikethrough).toBe(true);
		expect(ui.cell(done, 6).strikethrough).toBeFalsy();
	});

	it('keeps the selected tab on accent text once clicking has focused it', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('show   all  active  done');
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const black = { r: 0, g: 0, b: 0 };

		// Clicking a tab focuses it, which mustn't turn its accent-filled text white.
		ui.type(`\x1b[<0;22;${tabs + 1}M\x1b[<0;22;${tabs + 1}m`);
		await expect.poll(() => ui.cell(tabs, 21).underline).toBeFalsy();
		expect(ui.cell(tabs, 21).fg).toMatchObject(black);
	});

	it('syncs labels with their controls and focuses the control when clicked', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const row = ui.lines().indexOf(EMPTY_DRAFT);
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		/** Whether each label is bold, and in which color. */
		const labels = () =>
			[row, tabs].map((y) => {
				const { bold, fg } = ui.cell(y, 0);
				return bold ? (fg!.r === 0 ? 'accent' : 'bright') : 'subtle';
			});
		expect(labels()).toEqual(['subtle', 'subtle']);
		const rule = () => ui.cell(row, 26).fg;
		const rest = rule();

		// Hovering the field brightens its label, and hovering the label rules the field white.
		ui.type(`\x1b[<35;10;${row + 1}M`);
		await expect.poll(labels).toEqual(['bright', 'subtle']);
		ui.type(`\x1b[<35;60;${row + 1}M`);
		await expect.poll(labels).toEqual(['subtle', 'subtle']);
		expect(rule()).toEqual(rest);
		ui.type(`\x1b[<35;2;${row + 1}M`);
		await expect.poll(labels).toEqual(['bright', 'subtle']);
		expect(rule()).not.toEqual(rest);

		// Clicking a label focuses its control, and the label takes the accent.
		ui.type(`\x1b[<0;2;${row + 1}M\x1b[<0;2;${row + 1}m`);
		// The focused control's tab value, or its name.
		const focused = (): string | null | undefined => {
			const active = ui.document.activeElement;
			return active?.getAttributeNS(null, 'value') ?? active?.getAttributeNS(null, 'name');
		};
		await expect.poll(focused).toBe('draft');
		await expect.poll(labels).toEqual(['accent', 'subtle']);
		ui.type(`\x1b[<0;2;${tabs + 1}M\x1b[<0;2;${tabs + 1}m`);
		await expect.poll(labels).toEqual(['subtle', 'accent']);
		expect(focused()).toBe('all');
	});

	it('moves between tabs with arrow keys, and indicates focus only from the keyboard', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('show   all  active  done');
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const selected = (): string | null | undefined =>
			ui.root.querySelector('[aria-pressed=true]')?.getAttributeNS(null, 'value');
		const focused = (): string | null | undefined =>
			ui.document.activeElement?.getAttributeNS(null, 'value');
		const visible = (): boolean => ui.document.activeElement?.matches(':focus-visible') ?? false;

		// Clicking a tab focuses it without indicating focus.
		ui.type(`\x1b[<0;9;${tabs + 1}M\x1b[<0;9;${tabs + 1}m`);
		await expect.poll(focused).toBe('all');
		expect(visible()).toBe(false);

		// Arrows select and focus the next tab, wrapping, and the keyboard indicates focus.
		ui.terminal.press('ArrowLeft');
		await expect.poll(selected).toBe('done');
		expect([focused(), visible()]).toEqual(['done', true]);
		ui.terminal.press('ArrowRight');
		await expect.poll(selected).toBe('all');
		ui.terminal.press('End');
		await expect.poll(selected).toBe('done');
		ui.terminal.press('Home');
		await expect.poll(selected).toBe('all');
		expect(focused()).toBe('all');

		// Only the selected tab is in the tab order.
		ui.terminal.press('Tab');
		await expect.poll(focused).not.toBe('all');
		expect(focused()).not.toBe('active');
	});

	it("keeps a button's own hover and focus on the selected tab", async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const fill = () => ui.cell(tabs, 7).bg;
		const rest = fill();
		ui.type(`\x1b[<35;10;${tabs + 1}M`);
		await expect.poll(fill).not.toEqual(rest);
		const hovered = fill();
		ui.type(`\x1b[<35;60;${tabs + 1}M`);
		await expect.poll(fill).toEqual(rest);
		for (let i = 0; i < 3; i++) {
			ui.terminal.press('Tab');
		}
		await expect.poll(fill).not.toEqual(rest);
		expect(fill()).not.toEqual(hovered);
	});

	it('leaves the label alone while the add button is hovered', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const row = ui.lines().indexOf(EMPTY_DRAFT);
		const rest = ui.cell(row, 30).bg;
		ui.type(`\x1b[<35;33;${row + 1}M`);
		await expect.poll(() => ui.cell(row, 30).bg).not.toEqual(rest);
		expect(ui.cell(row, 0).bold).toBeFalsy();
	});

	it('hovers a task only over its own cells', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      □ switch tabs');
		const row = ui.lines().indexOf('      □ switch tabs');
		ui.type(`\x1b[<35;12;${row + 1}M`);
		await expect.poll(() => ui.cell(row, 8).bold).toBe(true);
		ui.type(`\x1b[<35;28;${row + 1}M`);
		await expect.poll(() => ui.cell(row, 8).bold).toBeFalsy();
	});

	it('bolds a task while it is hovered', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
		const row = ui.lines().indexOf('      □ demo @clack/ui');

		ui.type(`\x1b[<35;12;${row + 1}M`);
		await expect.poll(() => ui.cell(row, 8).bold).toBe(true);
		expect(ui.cell(row + 1, 8).bold).toBeFalsy();
		ui.type(`\x1b[<35;12;${row + 2}M`);
		await expect.poll(() => ui.cell(row, 8).bold).toBeFalsy();
		expect(ui.cell(row + 1, 8).bold).toBe(true);
	});

	it('tracks the pointer over blank cells outside the app at a fixed width', async () => {
		await using ui = await setup();
		await expect.poll(ui.pane).toEqual(['pointer   -   -']);

		// A motion report with no button held, at the bottom-right cell of the 64x16 terminal.
		ui.terminal.type('\x1b[<35;64;16M');
		await expect.poll(ui.pane).toEqual(['pointer  63  15']);
		ui.terminal.type('\x1b[<35;1;1M');
		await expect.poll(ui.pane).toEqual(['pointer   0   0']);
	});

	it('logs events newest first and fades them out', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);

		ui.terminal.type('\x1b[<0;2;2M\x1b[<0;2;2m');
		await expect
			.poll(ui.pane)
			.toEqual(['pointer   1   1', 'click    1   1', 'up   0   1   1', 'down 0   1   1']);
		await expect.poll(ui.pane, { timeout: 4000 }).toEqual(['pointer   1   1']);
	});
});
