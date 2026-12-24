import { describe, expect, it, vi } from 'vitest';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import { fps, type FrameClock } from '../../../packages/ui/src/terminal/frame-clock.ts';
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

async function setup(initial: AppProps = props, clock: FrameClock = fps(60)) {
	const ui = await createTestUI({ cols: 64, rows: 16, clock, layout: 'css' });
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

/** Presses and releases the mouse on a cell of the app; SGR reports count from one. */
function click(ui: { type(input: string): void }, [x, y]: readonly [number, number]): void {
	ui.type(`\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`);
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

/** A clock that steps 16ms a frame however busy the machine is, and looks at every frame. */
function stepping() {
	let now = performance.now();
	const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
	const clock = {
		look: () => {},
		async next() {
			clock.look();
			await new Promise((resolve) => setTimeout(resolve, 1));
			return (now += 16);
		},
		[Symbol.dispose]: () => spy.mockRestore(),
	};
	return clock;
}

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
		await expect.poll(ui.lines).toContain('      ■ type into an input');

		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain('      □ ship it');
		expect(ui.lines().indexOf('      □ ship it')).toBe(6);
		await expect.poll(ui.lines).toContain('tasks · 3 left');
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		expect(draft.value).toBe('');
	});

	it('toggles a row and adds a task with the mouse', async () => {
		await using ui = await setup();
		// Hit testing uses the last painted frame, so wait for the first one.
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
		// A checked-off task sinks below the unfinished ones.
		click(ui, [8, 6]);
		await expect.poll(ui.lines).toContain('      ■ demo @clack/ui');
		await expect
			.poll(() => ui.lines().slice(6, 10))
			.toEqual([
				'      □ switch tabs',
				'      □ type into an input',
				'      ■ demo @clack/ui',
				'      ■ render with preact',
			]);
		await expect.poll(ui.lines).toContain('tasks · 2 left');
		// The undo notice comes in below the log.
		expect(ui.pane().slice(0, 4)).toEqual([
			// The log reports viewport cells, which count the demo's padding.
			'pointer  10   7',
			'click   10   7',
			'up   0  10   7',
			'down 0  10   7',
		]);

		ui.terminal.press('Tab');
		ui.terminal.type('by mouse');
		await expect.poll(ui.lines).toContain(draftRow('by mouse'));
		click(ui, [31, 2]);
		await expect.poll(ui.lines).toContain('      □ by mouse');
		// The filter tabs are buttons too: showing only finished tasks hides the new one.
		click(ui, [23, 4]);
		await expect.poll(ui.lines).not.toContain('      □ by mouse');
		await expect.poll(ui.lines).toContain('      ■ type into an input');
		// Switching tabs checks off the task that asks for it.
		await expect.poll(ui.lines).toContain('      ■ switch tabs');
	});

	it('rules fields and inactive tabs, and strikes out done tasks', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		await expect.poll(ui.lines).toContain('      ■ render with preact');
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
		await expect.poll(() => ui.cell(done, 8).strikethrough).toBe(true);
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
		await expect.poll(rule).toEqual(rest);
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
		await expect.poll(ui.lines).toContain('      ■ render with preact');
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

	it('moves only the tasks a filter adds or takes away', async () => {
		using clock = stepping();
		await using ui = await setup(props, clock);
		/** The column a task's box is in, -1 when it isn't on screen. */
		const column = (text: string) => {
			const line = ui.lines().find((row) => row.includes(text));
			return line === undefined ? -1 : line.search(/[□■]/);
		};
		/** Where a held task and a changing one are in each frame of picking a tab. */
		const pick = async (tab: readonly [number, number], end: string) => {
			const seen = {
				held: new Set<number>(),
				changing: new Set<number>(),
				shades: [255],
				torn: false,
			};
			clock.look = () => {
				seen.held.add(column('demo @clack/ui'));
				// Its text comes apart on the way, so it goes by its row.
				const line = ui.lines()[9]!;
				const x = line.search(/\S/);
				seen.changing.add(x);
				seen.torn ||= /[▁-▟─-╿]/.test(line);
				const fg = x < 0 ? null : ui.cell(9, x).fg;
				if (fg && typeof fg === 'object') {
					seen.shades.push(fg.r);
				}
			};
			click(ui, tab);
			await expect.poll(() => ui.lines()[9]).toBe(end);
			return seen;
		};
		await expect.poll(() => column('render with preact')).toBe(6);

		// To a later tab, tasks leave by the left, fading as they go.
		const left = await pick([14, 4], '');
		expect([...left.held]).toEqual([6]);
		expect(left.torn).toBe(true);
		// The farthest column can go by between two frames.
		expect([...left.changing].filter((x) => x > 3).toSorted()).toEqual([4, 5, 6]);
		expect(Math.min(...left.shades)).toBeLessThan(64);
		await expect.poll(() => ui.lines().slice(6, 10).filter(Boolean).length).toBe(2);

		// Back to an earlier one, they come in from there.
		const back = await pick([8, 4], '      ■ render with preact');
		expect([...back.held]).toEqual([6]);
		expect(back.torn).toBe(true);
		expect([...back.changing].filter((x) => x > 3).toSorted()).toEqual([4, 5, 6]);
		expect(Math.min(...back.shades)).toBeLessThan(64);
	});

	it('brings tasks in one after another, noise first and words last', async () => {
		using clock = stepping();
		await using ui = await setup(props, clock);
		await expect.poll(ui.lines).toContain('      ■ render with preact');
		click(ui, [21, 4]);
		await expect.poll(() => ui.lines()[8]).toBe('');

		const tasks = ['□ demo @clack/ui', '□ type into an input'];
		/** For each task, the frame it shows up in, its box lands in, and its words are whole in. */
		const frames = tasks.map(() => [-1, -1, -1]);
		let frame = 0;
		clock.look = () => {
			frame++;
			tasks.forEach((task, i) => {
				const line = ui.lines()[6 + i]!;
				const reached = [
					line.trim() !== '' && !line.includes('■'),
					line[6] === '□',
					line.includes(task),
				];
				reached.forEach((yes, k) => {
					if (yes && frames[i]![k] === -1) {
						frames[i]![k] = frame;
					}
				});
			});
		};
		click(ui, [8, 4]);
		await expect.poll(() => ui.lines()[7]).toBe(`      ${tasks[1]}`);
		for (const [shown, landed, whole] of frames) {
			expect(landed! - shown!).toBeGreaterThan(5);
			expect(whole! - landed!).toBeGreaterThan(3);
		}
		expect(frames[1]![0]! - frames[0]![0]!).toBeGreaterThan(1);
	});

	it('swaps the tasks of two tabs that share none in place', async () => {
		using clock = stepping();
		await using ui = await setup(props, clock);
		const rows = () => ui.lines().slice(6, 10).filter(Boolean);
		await expect.poll(ui.lines).toContain('      ■ render with preact');
		click(ui, [21, 4]);
		await expect.poll(rows).toEqual(['      ■ switch tabs', '      ■ render with preact']);

		// The old tasks break up from the side they leave by, and the new ones are there before those are gone.
		const seen: string[][] = [];
		clock.look = () => seen.push(ui.lines().slice(6, 10));
		click(ui, [14, 4]);
		await expect.poll(rows).toEqual(['      □ demo @clack/ui', '      □ type into an input']);
		expect(seen.every((lines) => lines[0] !== '' && lines[1] !== '')).toBe(true);
		expect(seen.every((lines) => lines[2] === '' && lines[3] === '')).toBe(true);
		expect(seen.some(([first]) => /^ *\S switch \S*[▁-▟─-╿]$/.test(first!))).toBe(true);
		expect(seen.some(([first]) => /demo \S*[▁-▟─-╿]/.test(first!))).toBe(true);
	});

	it('fades every task out before the rows close up, all at once', async () => {
		using clock = stepping();
		await using ui = await setup(props, clock);
		const row = (text: string) => ui.lines().findIndex((line) => line.includes(text));
		await expect.poll(() => row('render with preact')).toBe(9);

		// Picking a tab also finishes the task that asks for it, which reorders the list.
		const leaving = [row('demo @clack/ui'), row('type into an input')];
		const dimmest = new Map(leaving.map((y) => [y, 255]));
		let rows = [row('render with preact')];
		clock.look = () => {
			rows.push(row('render with preact'));
			for (const y of leaving) {
				// The brightest cell of the row: some pieces are brighter than the rest.
				const shades = [...ui.lines()[y]!].flatMap((c, x) => {
					const fg = c === ' ' ? null : ui.cell(y, x).fg;
					return fg && typeof fg === 'object' ? [fg.r] : [];
				});
				if (shades.length > 0) {
					dimmest.set(y, Math.min(dimmest.get(y)!, Math.max(...shades)));
				}
			}
		};
		click(ui, [21, 4]);
		await expect.poll(() => row('render with preact')).toBe(7);
		expect([...new Set(rows)]).toEqual([9, 7]);
		for (const y of leaving) {
			expect(dimmest.get(y), `row ${y}`).toBeLessThan(32);
		}

		rows = [row('render with preact')];
		click(ui, [8, 4]);
		await expect.poll(() => row('render with preact')).toBe(9);
		expect([...new Set(rows)]).toEqual([7, 9]);
	});

	it('skips the tasks a filter hides when tabbing', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      ■ render with preact');
		click(ui, [21, 4]);
		await expect.poll(() => ui.lines().slice(6, 10).filter(Boolean).length).toBe(2);
		const names = [];
		for (let i = 0; i < 3; i++) {
			ui.terminal.press('Tab');
			const before = names.at(-1) ?? 'filter';
			const name = () => ui.document.activeElement?.getAttribute('name');
			await expect.poll(name).not.toBe(before);
			names.push(name());
		}
		// The two finished tasks, the notice's button.
		expect(names.map((name) => name?.replace(/\d+/, ''))).toEqual(['task-', 'task-', 'undo']);
	});

	it('offers to undo a finished task', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
		const screen = () => ui.terminal.screen.getLines().join('\n');

		click(ui, [8, 6]);
		await expect.poll(ui.lines).toContain('      ■ demo @clack/ui');
		await expect.poll(screen).toMatch(/[░▒▓]{3}/);
		await expect.poll(screen).toContain('undo');
		// The notice slides up into place before it can be clicked there.
		const at = () => {
			const rows = ui.terminal.screen.getLines();
			const y = rows.findIndex((line) => line.includes('undo'));
			return [y < 0 ? -1 : rows[y]!.indexOf('undo'), y];
		};
		await expect.poll(at).toEqual([expect.any(Number), 13]);
		const [x, y] = at();
		click(ui, [x! - PAD_X, y! - PAD_Y]);
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
		await expect.poll(screen).not.toContain('undo');
		await expect.poll(screen).not.toMatch(/[░▒▓]/);
	});

	it('takes the line off a finished task under the pointer and keeps it faded', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('      ■ render with preact');
		const row = ui.lines().indexOf('      ■ render with preact');
		const cell = () => ui.cell(row, 8);
		await expect.poll(() => cell().strikethrough).toBe(true);
		await expect.poll(() => cell().fg).toMatchObject({ r: 128, g: 128, b: 128 });

		ui.type(`\x1b[<35;12;${row + 1}M`);
		await expect.poll(() => cell().strikethrough).toBeFalsy();
		expect(cell().fg).toMatchObject({ r: 128, g: 128, b: 128 });
	});

	it('hides the event pane in a narrow terminal', async () => {
		await using ui = await setup();
		await expect.poll(ui.pane).toEqual(['pointer   -   -']);
		ui.terminal.resize(50, 16);
		await expect.poll(() => ui.terminal.screen.getLines().join('')).not.toContain('pointer');
		await expect.poll(ui.lines).toContain('      □ demo @clack/ui');
	});
});
