import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CSSStyleSheet } from '../../../packages/ui/src/index.ts';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import { fps } from '../../../packages/ui/src/terminal/frame-clock.ts';
import { computedStyle } from '../../../packages/ui/src/css/style-document.ts';
import type { HTMLInputElement } from '@clack/ui';
import type { AppProps } from './app.tsx';

const props: AppProps = {
	tasks: [
		{ id: 1, text: 'render with react', done: true },
		{ id: 2, text: 'type into an input', done: false, completesOn: 'input' },
		{ id: 3, text: 'switch tabs', done: false, completesOn: 'tabs' },
		{ id: 4, text: 'demo @clack/ui', done: false },
	],
};

/** A dark background color report, as a terminal answers OSC 11. */
const DARK_BACKGROUND = '\x1b]11;rgb:1e1e/1e1e/1e1e\x1b\\';
/** A light background color report. */
const LIGHT_BACKGROUND = '\x1b]11;rgb:ffff/ffff/ffff\x1b\\';
/** The terminal reporting its palette's cyan (OSC 4). */
const CYAN = '\x1b]4;6;rgb:0000/8080/8080\x1b\\';

async function setup(initial: AppProps = props, background = DARK_BACKGROUND) {
	const ui = await createTestUI({ cols: 64, rows: 16, clock: fps(60) });
	const { document } = ui;
	// The test terminal doesn't answer the color probe, so report its background as it would.
	ui.terminal.input.write(background);
	const dark = document.defaultView!.matchMedia('(prefers-color-scheme: dark)');
	await expect.poll(() => dark.matches).toBe(background === DARK_BACKGROUND);
	// What `import sheet from './app.css' with { type: 'css' }` gives index.ts.
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(readFileSync(new URL('../../preact/src/app.css', import.meta.url), 'utf8'));
	document.adoptedStyleSheets = [sheet];
	// React reads `window` and `document` as it loads, so the app is imported once they point at this UI.
	const shims = ui.applyShims(globalThis);
	const { mount } = await import('./app.tsx');
	const root = document.createElement('div');
	document.documentElement!.appendChild(root);
	const unmount = mount(root, initial);
	// React commits on its own schedule, not inside `render()`: wait for the first one.
	await expect.poll(() => root.firstChild).not.toBeNull();
	/** The sidebar's lines, right of the app, without blank ones. */
	const sidebar = (): string[] =>
		ui.terminal.screen
			.getLines()
			.map((line) => line.slice(PANE).trimEnd())
			.filter(Boolean);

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
		pane: () => sidebar().filter((line) => !isHint(line)),
		/** The shortcuts below the log, one to a line. */
		hints: () => sidebar().filter(isHint),
		/** The first cell of the `index`th shortcut's keycap. */
		keycap: (index: number) =>
			ui.terminal.getCell(
				ui.terminal.screen.getLines().findIndex((line) => isHint(line.slice(PANE))) + index,
				PANE + 1,
			),
		/** A cell of the app, counted from inside the demo's padding. */
		cell: (row: number, col: number) => ui.terminal.getCell(row + PAD_Y, col + PAD_X),
		/** Type input whose SGR mouse reports count cells from inside the demo's padding. */
		type: (input: string) =>
			ui.terminal.type(
				input.replace(
					// oxlint-disable-next-line eslint/no-control-regex -- SGR mouse reports start with ESC.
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
			// React flushes passive effects on a scheduler task after unmounting, and those still read the globals.
			await new Promise((resolve) => setImmediate(resolve));
			shims[Symbol.dispose]();
			await ui[Symbol.asyncDispose]();
		},
	} satisfies TestUI & Record<string, unknown>;
}

/** Whether a sidebar line is a shortcut: a keycap, whose edge is a thin right border. */
function isHint(line: string): boolean {
	return line.includes('▕');
}

/** A shortcut's line in the sidebar: the keycap in the label column, then its action on the values' column. */
function hint(keys: string, action: string): string {
	return `${` ${keys}▕`.padEnd(7)} ${action}`;
}

/**
 * The draft row: a label, the padded 20-cell input showing `value`, and the add button. While the draft has focus,
 * its ring's sides sit in the cells either side of it.
 */
function draftRow(value: string, focused = false): string {
	const [left, right] = focused ? ['│', '│'] : [' ', ' '];
	return `new  ${left} ${value.padEnd(20)} ${right} \uf067 add`;
}

const EMPTY_DRAFT = draftRow('what needs doing?');

/**
 * How a label's first cell paints: subtle at rest, bold in the terminal's own color while hovered,
 * and bold in the accent while its control is focused.
 */
type Label = 'subtle' | 'bright' | 'accent';

function label(cell: { fg: unknown; bold: boolean }): Label {
	if (!cell.bold) {
		return 'subtle';
	}
	return cell.fg === null ? 'bright' : 'accent';
}

/** The column task text starts on, past the label gutter: the checkbox, then a gap. */
const KEYLINE_CELLS = 6;

/** The demo's padding: one cell above and below, two either side. */
const PAD_X = 2;
const PAD_Y = 1;

/** The column the event pane starts on, right of the app. */
const PANE = 39 + PAD_X;

describe('react example', () => {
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
			'      ■ render with react',
			'',
			'',
			'',
			'',
			'',
		]);
		// The sidebar stacks the shortcuts for the focused control, each key in a keycap whose edge is a thin
		// right border.
		expect(ui.hints()).toEqual([hint('⇥', 'focus'), hint('t', 'accent'), hint('^c', 'quit')]);
	});

	it('types a task through the terminal and adds it with Enter', async () => {
		await using ui = await setup();
		const draft = ui.query<HTMLInputElement>('input[name=draft]');

		ui.terminal.press('Tab');
		await expect.poll(() => ui.document.activeElement).toBe(draft);

		ui.terminal.type('ship it');
		await expect.poll(ui.lines).toContain(draftRow('ship it', true));
		// Typing into the input checks off the task that asks for it.
		expect(ui.lines()).toContain('      ■ type into an input');

		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain('      □ ship it');
		expect(ui.lines().indexOf('      □ ship it')).toBe(6);
		expect(ui.lines()).toContain('tasks · 3 left');
		expect(ui.lines()).toContain(draftRow('what needs doing?', true));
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
			'      ■ render with react',
		]);
		expect(ui.lines()).toContain('tasks · 2 left');
		expect(ui.pane()).toEqual([
			// The log reports viewport cells, which count the demo's padding.
			'pointer  10   7',
			'click    10   7',
			'up   0   10   7',
			'down 0   10   7',
		]);

		// Clicking the row focused its checkbox, as a label's click does.
		expect(ui.document.activeElement?.getAttribute('name')).toBe('task-4');
		ui.query<HTMLInputElement>('input[name=draft]').focus();
		ui.terminal.type('by mouse');
		await expect.poll(ui.lines).toContain(draftRow('by mouse', true));
		click(31, 2);
		await expect.poll(ui.lines).toContain('      □ by mouse');
		// The filter tabs are radio buttons in labels: showing only finished tasks hides the new one.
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
		const done = ui.lines().indexOf('      ■ render with react');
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

	it('rules the draft field white while it holds text, through :placeholder-shown', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const input = ui.query<HTMLInputElement>('input[name=draft]');
		// The test terminal draws no underline colors, so read the rule's color from the stylesheet.
		const rule = (): unknown => computedStyle(input).get('border-bottom-color');
		const gray = rule();

		input.focus();
		ui.terminal.type('milk');
		await expect.poll(ui.lines).toContain(draftRow('milk', true));
		// Focused, the rule takes the accent; once focus leaves, it stays solid while the field holds text.
		input.blur();
		expect(input.matches(':placeholder-shown')).toBe(false);
		// React also mirrors a controlled field's value into its `value` attribute, so this holds in a browser too.
		expect(input.getAttribute('value')).toBe('milk');
		expect(rule()).not.toEqual(gray);

		// Adding the task empties the field, and the rule goes back to gray.
		input.focus();
		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain('      □ milk');
		input.blur();
		expect(input.matches(':placeholder-shown')).toBe(true);
		expect(rule()).toEqual(gray);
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
		const labels = (): Label[] => [label(ui.cell(row, 0)), label(ui.cell(tabs, 0))];
		expect(labels()).toEqual(['subtle', 'subtle']);

		// Hovering the field brightens its label, and hovering the label rules the field white.
		ui.type(`\x1b[<35;10;${row + 1}M`);
		await expect.poll(labels).toEqual(['bright', 'subtle']);
		ui.type(`\x1b[<35;2;${row + 1}M`);
		await expect.poll(labels).toEqual(['bright', 'subtle']);
		expect(ui.cell(row, 10).underline).toBe('single');

		// Clicking a label focuses its control, and the label takes the accent.
		ui.type(`\x1b[<0;2;${row + 1}M\x1b[<0;2;${row + 1}m`);
		// The focused control's tab value, or its name. React gives the draft field a `value` attribute, so only a
		// radio button's value counts.
		const focused = (): string | null | undefined => {
			const active = ui.document.activeElement;
			return active?.getAttributeNS(null, 'type') === 'radio'
				? active.getAttributeNS(null, 'value')
				: active?.getAttributeNS(null, 'name');
		};
		await expect.poll(focused).toBe('draft');
		await expect.poll(labels).toEqual(['accent', 'subtle']);
		// Move off the label first, so hovering doesn't hold it bright.
		ui.type(`\x1b[<35;2;${tabs + 1}M\x1b[<0;2;${tabs + 1}M\x1b[<0;2;${tabs + 1}m`);
		await expect.poll(labels).toEqual(['subtle', 'accent']);
		expect(focused()).toBe('all');
	});

	it('draws subtle text in black on a light terminal, and follows the terminal between schemes', async () => {
		// tty only blends translucent ink in truecolor; in 16 colors both schemes' ink is one gray.
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup(props, LIGHT_BACKGROUND);
		vi.unstubAllEnvs();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const draft = ui.lines().indexOf(EMPTY_DRAFT);
		// The subtle ink's red channel: darker on light terminals than on dark ones.
		const ink = (): number => ui.cell(draft, 0).fg?.r ?? Number.NaN;
		const light = ink();
		expect(light).toBeLessThan(255);
		// Body text keeps the terminal's own color.
		const row = ui.lines().findIndex((line) => line.includes('demo @clack/ui'));
		expect(ui.cell(row, KEYLINE_CELLS + 2).fg).toBeNull();

		ui.terminal.input.write(DARK_BACKGROUND);
		await expect.poll(ink).toBeGreaterThan(light);
		expect(ui.cell(row, KEYLINE_CELLS + 2).fg).toBeNull();
	});

	it('moves between tabs with arrow keys, and indicates focus only from the keyboard', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('show   all  active  done');
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const selected = (): string | null | undefined =>
			ui.root.querySelector('input[name=filter]:checked')?.getAttributeNS(null, 'value');
		const focused = (): string | null | undefined =>
			ui.document.activeElement?.getAttributeNS(null, 'value');
		const visible = (): boolean => ui.document.activeElement?.matches(':focus-visible') ?? false;

		// Clicking a tab focuses it without indicating focus.
		ui.type(`\x1b[<0;9;${tabs + 1}M\x1b[<0;9;${tabs + 1}m`);
		await expect.poll(focused).toBe('all');
		expect(visible()).toBe(false);

		// Arrows check and focus the next radio button, wrapping, and the keyboard indicates focus.
		ui.terminal.press('ArrowLeft');
		await expect.poll(selected).toBe('done');
		expect([focused(), visible()]).toEqual(['done', true]);
		// The list follows the checked radio button.
		await expect.poll(ui.lines).toContain('      ■ render with react');
		expect(ui.lines()).not.toContain('      □ demo @clack/ui');
		ui.terminal.press('ArrowRight');
		await expect.poll(selected).toBe('all');
		expect(focused()).toBe('all');

		// The group is one Tab stop.
		ui.terminal.press('Tab');
		await expect.poll(focused).not.toBe('all');
		expect(ui.document.activeElement?.getAttribute('name')).not.toBe('filter');
	});

	it('draws a hovered inactive tab’s text in the accent, not the accent’s text color', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('show   all  active  done');
		const tabs = ui.lines().findIndex((line) => line.startsWith('show'));
		const subtle = ui.cell(tabs, 21).fg;

		ui.type(`\x1b[<35;22;${tabs + 1}M`);
		await expect.poll(() => ui.cell(tabs, 21).fg).not.toEqual(subtle);
		// The button's own AccentColorText is black, which would vanish into the dark terminal.
		expect(ui.cell(tabs, 21).fg).not.toEqual({ r: 0, g: 0, b: 0 });
		expect(ui.cell(tabs, 21).fg).toEqual(ui.cell(tabs, 6).bg);
		vi.unstubAllEnvs();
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
			.toEqual(['pointer   1   1', 'click     1   1', 'up   0    1   1', 'down 0    1   1']);
		await expect.poll(ui.pane, { timeout: 4000 }).toEqual(['pointer   1   1']);
	});

	it('fades log entries out with CSS, through the colors between', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);

		ui.terminal.type('\x1b[<0;2;2M');
		// The entry's first cell, under the pointer readout.
		const logRow = (): number =>
			ui.terminal.screen.getLines().findIndex((line) => line.slice(PANE).startsWith('pointer')) + 1;
		const inks = new Set<string>();
		await expect
			.poll(
				() => {
					const { char, fg } = ui.terminal.getCell(logRow(), PANE);
					if (char === 'd') {
						inks.add(JSON.stringify(fg));
					}
					return ui.pane();
				},
				{ interval: 10, timeout: 4000 },
			)
			.toEqual(['pointer   1   1']);
		expect(inks.size).toBeGreaterThan(2);
		vi.unstubAllEnvs();
	});

	it('shows the shortcuts of the focused control', async () => {
		await using ui = await setup();
		await expect
			.poll(ui.hints)
			.toEqual([hint('⇥', 'focus'), hint('t', 'accent'), hint('^c', 'quit')]);

		// Tab moves focus to the draft first.
		ui.type('\t');
		await expect.poll(ui.hints).toEqual([hint('↵', 'add'), hint('⇥', 'next'), hint('^c', 'quit')]);
		// Buttons click on Enter or Space.
		ui.type('\t');
		await expect
			.poll(ui.hints)
			.toEqual([hint('↵ ␣', 'add'), hint('⇥', 'next'), hint('^c', 'quit')]);
		ui.type('\t');
		await expect
			.poll(ui.hints)
			.toEqual([hint('←→', 'filter'), hint('⇥', 'next'), hint('^c', 'quit')]);
	});

	it('inverts a keycap while its key is held', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		const keycap = () => ui.keycap(0);
		ui.query<HTMLInputElement>('input[name=draft]').focus();
		await expect.poll(ui.hints).toEqual([hint('↵', 'add'), hint('⇥', 'next'), hint('^c', 'quit')]);
		expect(keycap().char).toBe('↵');
		// At rest the keycap keeps the UA's kbd fill.
		const rest = keycap().bg;

		// The test terminal reports no releases, so the keyup comes at once and the press shows briefly.
		ui.type('\r');
		await expect.poll(() => keycap().bg).toEqual({ r: 0xee, g: 0xee, b: 0xee });
		expect(keycap().fg).toEqual({ r: 0x44, g: 0x44, b: 0x44 });
		await expect.poll(() => keycap().bg).toEqual(rest);
		vi.unstubAllEnvs();
	});

	it('picks an accent with t, easing the root accent-color to it', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const picker = (): string | undefined => ui.lines().find((line) => line.startsWith('hue'));
		// The add button fills with the accent: its first cell, right of the draft.
		const addFill = () => ui.cell(2, 30).bg;
		const before = addFill();

		ui.type('t');
		await expect.poll(picker).toBeDefined();
		await expect
			.poll(ui.hints)
			.toEqual([hint('←→', 'pick'), hint('↵', 'keep'), hint('esc', 'undo')]);

		const picked = (): string | null | undefined =>
			ui.root.querySelector('input[name=accent]:checked')?.getAttributeNS(null, 'value');
		expect(picked()).toBe('auto');
		ui.type('\x1b[C');
		await expect.poll(picked).toBe('blue');
		// The blue swatch, right after the `auto` one: two cells wide, a cell apart.
		const blue = () =>
			ui.cell(
				ui.lines().findIndex((line) => line.startsWith('hue')),
				10,
			).bg;
		// The root takes the checked swatch's accent through `:has()`, and eases there through the colors between.
		const fills = new Set<string>();
		await expect
			.poll(
				() => {
					const fill = addFill();
					fills.add(JSON.stringify(fill));
					return fill;
				},
				{ interval: 10, timeout: 3000 },
			)
			.toEqual(blue());
		expect(blue()).not.toEqual(before);
		expect(fills.size).toBeGreaterThan(2);

		// Escape puts the old accent back and closes the picker.
		ui.type('\x1b');
		await expect.poll(picker).toBeUndefined();
		expect(picked()).toBe('auto');
		await expect.poll(addFill, { timeout: 3000 }).toEqual(before);
		vi.unstubAllEnvs();
	});

	it('keeps the pick on Enter, underlining the checked swatch', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const hue = (): number => ui.lines().findIndex((line) => line.startsWith('hue'));
		const addFill = () => ui.cell(2, 30).bg;
		const before = addFill();

		ui.type('t');
		await expect.poll(hue).toBeGreaterThan(0);
		// The swatches start a cell past the label, two cells each with a cell between: `auto` is checked.
		expect(ui.cell(hue(), 6).underline).toBe('single');
		expect(ui.cell(hue(), 9).underline).toBeFalsy();
		ui.type('\x1b[C\x1b[C\x1b[C');
		await expect.poll(() => ui.cell(hue(), 15).underline).toBe('single');
		expect(ui.cell(hue(), 6).underline).toBeFalsy();
		const red = ui.cell(hue(), 15).bg;
		await expect.poll(addFill, { interval: 10, timeout: 3000 }).toEqual(red);

		// The picker hides, but the root keeps the accent of the radio button still checked in it.
		ui.type('\r');
		await expect.poll(hue).toBe(-1);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(addFill()).toEqual(red);
		expect(red).not.toEqual(before);
		vi.unstubAllEnvs();
	});

	it('puts focus back where it was when the picker closes', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const picker = (): string | undefined => ui.lines().find((line) => line.startsWith('hue'));
		const tab = ui.query<HTMLInputElement>('input[name=filter]:checked');

		tab.focus();
		ui.type('t');
		await expect.poll(picker).toBeDefined();
		expect(ui.document.activeElement).not.toBe(tab);
		ui.type('\r');
		await expect.poll(picker).toBeUndefined();
		expect(ui.document.activeElement).toBe(tab);

		// Opened with nothing focused, it leaves nothing focused.
		tab.blur();
		ui.type('t');
		await expect.poll(picker).toBeDefined();
		ui.type('\x1b');
		await expect.poll(picker).toBeUndefined();
		expect(['body', undefined]).toContain(ui.document.activeElement?.localName);
	});

	it('types t into the draft instead of opening the picker', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		ui.query<HTMLInputElement>('input[name=draft]').focus();
		ui.type('tea');
		await expect.poll(ui.lines).toContain(draftRow('tea', true));
		expect(ui.lines().some((line) => line.startsWith('hue'))).toBe(false);
	});

	it('highlights a task as it is added', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const row = (): number => ui.lines().indexOf('      □ milk');

		ui.query<HTMLInputElement>('input[name=draft]').focus();
		ui.type('milk\r');
		await expect.poll(row).toBeGreaterThan(0);
		const fills = new Set<string>();
		await expect
			.poll(
				() => {
					const { bg } = ui.cell(row(), KEYLINE_CELLS + 1);
					fills.add(JSON.stringify(bg));
					return bg;
				},
				{ interval: 10, timeout: 4000 },
			)
			.toBeNull();
		// It started on a fill and faded through others to none.
		expect(fills.size).toBeGreaterThan(2);
		vi.unstubAllEnvs();
	});

	it('darkens the add button while the pointer holds it down', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		// The add button's first cell, right of the draft.
		const addFill = () => ui.cell(2, 30).bg;
		// The terminal reports its cyan, the default accent, so css can mix it.
		ui.terminal.input.write(CYAN);
		const rest = { r: 0, g: 0x80, b: 0x80 };
		await expect.poll(addFill).toEqual(rest);
		// SGR mouse reports are 1-based: the same cell the mouse test clicks to add a task.
		const [x, y] = [32, 3];

		ui.type(`\x1b[<0;${x};${y}M`);
		// 70% of the accent, mixed with black.
		await expect.poll(addFill).toEqual({ r: 0, g: 90, b: 90 });
		// Released, it's only hovered.
		ui.type(`\x1b[<0;${x};${y}m`);
		await expect.poll(addFill).not.toEqual({ r: 0, g: 90, b: 90 });
		vi.unstubAllEnvs();
	});

	it('marks the filter and the picker as radio groups, and the event pane as a log', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const options = [
			...ui.root.querySelectorAll('input[name=filter]'),
		] as unknown as HTMLInputElement[];
		expect(options.map((option) => option.checked)).toEqual([true, false, false]);
		const groups = [...ui.root.querySelectorAll('[role=radiogroup]')];
		expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['show', 'hue']);
		expect(ui.root.querySelector('.events')?.role).toBe('log');

		options[2]!.click();
		await expect.poll(() => options.map((option) => option.checked)).toEqual([false, false, true]);
		await expect.poll(ui.lines).not.toContain('      □ demo @clack/ui');
	});

	it('scrolls a long draft to keep the caret in view', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		ui.query<HTMLInputElement>('input[name=draft]').focus();
		ui.terminal.type('write the release notes for 0.16');
		// The field shows 20 cells: the end of the value, then the caret's own cell.
		await expect.poll(ui.lines).toContain(draftRow('elease notes for 0.16'.slice(-19), true));
		ui.terminal.press('Ctrl+A');
		await expect.poll(ui.lines).toContain(draftRow('write the release no', true));
	});

	it('closes the picker on a second t, and when Tab takes focus out of it', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const picker = (): string | undefined => ui.lines().find((line) => line.startsWith('hue'));

		ui.type('t');
		await expect.poll(picker).toBeDefined();
		ui.type('t');
		await expect.poll(picker).toBeUndefined();
		// It stays closed: the closing `t` doesn't open it again.
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(picker()).toBeUndefined();

		ui.type('t');
		await expect.poll(picker).toBeDefined();
		ui.terminal.press('Tab');
		await expect.poll(picker).toBeUndefined();
		// And `t` opens it again from wherever Tab went.
		ui.query<HTMLButtonElement>('button[name=add]').focus();
		ui.type('t');
		await expect.poll(picker).toBeDefined();
	});

	it('keeps the picker open and focused when a click lands between swatches', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const hue = (): number => ui.lines().findIndex((line) => line.startsWith('hue'));

		ui.type('t');
		await expect.poll(hue).toBeGreaterThan(0);
		const swatch = ui.document.activeElement;
		expect(swatch?.getAttribute('name')).toBe('accent');
		// The gap between the `auto` and blue swatches.
		ui.type(`\x1b[<0;9;${hue() + 1}M\x1b[<0;9;${hue() + 1}m`);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(hue()).toBeGreaterThan(0);
		expect(ui.document.activeElement).toBe(swatch);
	});

	it('draws one focus ring after Escape and reopening', async () => {
		vi.stubEnv('COLORTERM', 'truecolor');
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		const hue = (): number => ui.lines().findIndex((line) => line.startsWith('hue'));

		ui.type('t');
		await expect.poll(hue).toBeGreaterThan(0);
		// Magenta takes focus and its ring, then Escape puts `auto` back while the row hides.
		ui.type('\x1b[C\x1b[C');
		await expect
			.poll(() => ui.root.querySelector('input[name=accent]:checked')?.getAttribute('value'))
			.toBe('magenta');
		ui.type('\x1b');
		await expect.poll(hue).toBe(-1);

		ui.type('t');
		await expect.poll(hue).toBeGreaterThan(0);
		// Only `auto`, focused again, has a ring: its sides sit in the cells either side of the swatch.
		await new Promise((resolve) => setTimeout(resolve, 100));
		const row = ui.lines()[hue()]!;
		expect(row.slice(5, 9)).toBe('│  │');
		expect(row.slice(11, 15)).not.toContain('│');
		vi.unstubAllEnvs();
	});

	it('highlights a new task only as it appears, not again on coming back to its tab', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain(EMPTY_DRAFT);
		ui.query<HTMLInputElement>('input[name=draft]').focus();
		ui.terminal.type('flash once');
		ui.terminal.press('Enter');
		await expect.poll(() => ui.root.querySelector('.task.added')).not.toBeNull();

		const tabs = [
			...ui.root.querySelectorAll('input[name=filter]'),
		] as unknown as HTMLInputElement[];
		tabs[2]!.click();
		tabs[0]!.click();
		await expect.poll(ui.lines).toContain('      □ flash once');
		expect(ui.root.querySelector('.task.added')).toBeNull();
	});
});
