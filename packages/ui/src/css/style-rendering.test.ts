import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI, type TestUI } from '../../test/ui.ts';
import type { UI } from '../terminal/ui.ts';
import type { Element, HTMLElement } from '../dom.ts';
import { CSSStyleSheet } from './style-sheet.ts';

const green = { r: 0, g: 205, b: 0 };
const blue = { r: 0, g: 0, b: 238 };

describe('style rendering', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('defaults div to a row with no gap or padding, and repaints when direction changes', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4 });
		const { document, terminal } = ui;
		const row = document.createElement('div');
		row.appendChild(label(document, 'A'));
		row.appendChild(label(document, 'B'));
		document.body!.appendChild(row);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['AB', '', '', '']);

		row.style.flexDirection = 'column';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['A', 'B', '', '']);

		row.style.flexDirection = '';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['AB', '', '', '']);
	});

	it('renders kbd as a one-row keycap two cells wider than its label', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { document, terminal } = ui;
		document.body!.innerHTML = 'a<kbd>Ctrl</kbd>b';

		await expect.poll(() => terminal.screen.getLines()).toEqual(['a Ctrl▕b', '']);
		for (let col = 1; col <= 6; col++) {
			expect(terminal.getCell(0, col)).toMatchObject({
				bg: { r: 0x44, g: 0x44, b: 0x44 },
				underline: 'single',
			});
		}
		expect(terminal.getCell(0, 2).fg).toMatchObject({ r: 0xee, g: 0xee, b: 0xee });
		expect(terminal.getCell(0, 6).fg).toMatchObject({ r: 0x94, g: 0x94, b: 0x94 });
		expect(terminal.getCell(0, 7).underline).toBe(false);
	});

	it('dims the kbd edge against an overridden background', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<kbd style="background-color: #004488">K</kbd>';

		await expect.poll(() => terminal.screen.getLines()).toEqual([' K▕', '']);
		expect(terminal.getCell(0, 2)).toMatchObject({
			bg: { r: 0x00, g: 0x44, b: 0x88 },
			fg: { r: 0x70, g: 0x94, b: 0xb8 },
		});
	});

	it('keeps the kbd edge visible on a light keycap', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<kbd style="color: #111; background-color: #eee">K</kbd>';

		await expect.poll(() => terminal.screen.getLines()).toEqual([' K▕', '']);
		expect(terminal.getCell(0, 2)).toMatchObject({
			bg: { r: 0xee, g: 0xee, b: 0xee },
			fg: { r: 0x86, g: 0x86, b: 0x86 },
		});
	});

	it('blends control fills over the background the terminal reports, and paints them opaque until then', async () => {
		await using ui = await createTestUI({ cols: 6, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<input size="2">';

		await expect.poll(() => terminal.getCell(0, 0).bg).toMatchObject({ r: 128, g: 128, b: 128 });

		// An OSC 11 reply: a near-black background, under an 8% white layer. The fills stay opaque until the
		// terminal reports its text color too, which focused controls and translucent ink draw in.
		terminal.input.write('\x1b]11;rgb:1e1e/1e1e/2e2e\x1b\\');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(terminal.getCell(0, 0).bg).toMatchObject({ r: 128, g: 128, b: 128 });
		terminal.input.write('\x1b]10;rgb:cdcd/d6d6/f4f4\x1b\\');
		await expect.poll(() => terminal.getCell(0, 0).bg).toMatchObject({ r: 48, g: 48, b: 62 });

		terminal.input.write('\x1b]11;rgb:f0f0/f0f0/f0f0\x1b\\');
		await expect.poll(() => terminal.getCell(0, 0).bg).toMatchObject({ r: 221, g: 221, b: 221 });
	});

	it('mixes the cyan the terminal reports, and leaves plain cyan to the palette', async () => {
		await using ui = await createTestUI({ cols: 6, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<span style="background-color: -ansi-cyan">a</span><span style="background-color: color-mix(in srgb, -ansi-cyan 50%, black)">b</span>';

		// The test terminal draws palette index 6 in VGA's cyan; the mix starts from xterm's 0 205 205.
		await expect.poll(() => terminal.getCell(0, 0).bg).toMatchObject({ r: 0, g: 128, b: 128 });
		await expect.poll(() => terminal.getCell(0, 1).bg).toMatchObject({ r: 0, g: 103, b: 103 });
		// An OSC 4 reply for palette entry 6.
		terminal.input.write('\x1b]4;6;rgb:8989/dcdc/ebeb\x1b\\');
		await expect.poll(() => terminal.getCell(0, 1).bg).toMatchObject({ r: 69, g: 110, b: 118 });
		// The plain color is still the palette index, which follows the terminal's theme.
		expect(terminal.getCell(0, 0).bg).toMatchObject({ r: 0, g: 128, b: 128 });
	});

	it('leaves the palette to the terminal without truecolor', async () => {
		vi.stubEnv('COLORTERM', '');
		await using ui = await createTestUI({ cols: 6, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<button>ok</button><span>x</span>';
		terminal.input.write('\x1b]4;6;rgb:8989/dcdc/ebeb\x1b\\');
		await expect.poll(() => terminal.screen.getLines()).toEqual([' ok x']);
		await new Promise((resolve) => setTimeout(resolve, 50));
		// Still palette index 6, which the test terminal draws in VGA's cyan.
		expect(terminal.getCell(0, 0).bg).toMatchObject({ r: 0, g: 128, b: 128 });
	});

	it('keeps control fills opaque without truecolor, which has nothing to blend them in', async () => {
		vi.stubEnv('COLORTERM', '');
		await using ui = await createTestUI({ cols: 6, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<input size="2"><span>x</span>';
		terminal.input.write('\x1b]11;rgb:1e1e/1e1e/2e2e\x1b\\');
		await expect.poll(() => terminal.screen.getLines()).toEqual(['    x']);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(terminal.getCell(0, 0).bg).toMatchObject({ r: 128, g: 128, b: 128 });
	});

	it('draws a button under accent-color: currentcolor with no text color', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { document, terminal } = ui;
		document.body!.innerHTML = '<div style="accent-color: currentcolor"><button>Go</button></div>';

		await expect.poll(() => terminal.screen.getLines().join('\n')).toContain('Go');
	});

	it('draws an underline mixed from currentcolor or the accent with no text color', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<u style="text-decoration-color: color-mix(in srgb, currentcolor 50%, transparent)">a</u><u style="text-decoration-color: rgb(from currentcolor r g b / 50%)">b</u><div style="accent-color: currentcolor"><u style="text-decoration-color: AccentColorText">c</u></div>';

		await expect.poll(() => terminal.screen.getLines()[0]).toBe('abc');
	});

	it('lets a span become a flex container', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4 });
		const { document, terminal } = ui;
		const column = document.createElement('span');
		column.style.display = 'flex';
		column.style.flexDirection = 'column';
		column.style.gap = '1px';
		column.appendChild(label(document, 'A'));
		column.appendChild(label(document, 'B'));
		document.body!.appendChild(column);
		document.body!.appendChild(label(document, 'C'));

		await expect.poll(() => terminal.screen.getLines()).toEqual(['AC', '', 'B', '']);
	});

	it('lets a div become one inline text item', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 4 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.style.gap = '1px';
		const flow = document.createElement('div');
		flow.style.display = 'inline';
		// These declarations apply to flex containers, not inline text.
		flow.style.flexDirection = 'column';
		flow.style.gap = '3px';
		flow.appendChild(document.createTextNode('A'));
		flow.appendChild(label(document, 'B'));
		document.body!.appendChild(flow);
		document.body!.appendChild(label(document, 'C'));

		await expect.poll(() => terminal.screen.getLines()).toEqual(['AB', '', 'C', '']);
	});

	it('uses gap and individual padding as whole terminal cells without inheriting them', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 5 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		const row = document.createElement('div');
		const padded = document.createElement('div');
		padded.style.gap = '2px';
		padded.style.paddingTop = '1px';
		padded.style.paddingRight = '3px';
		padded.style.paddingBottom = '1px';
		padded.style.paddingLeft = '2px';
		const inner = document.createElement('div');
		inner.appendChild(label(document, 'A'));
		inner.appendChild(label(document, 'B'));
		padded.appendChild(inner);
		padded.appendChild(label(document, 'C'));
		row.appendChild(padded);
		row.appendChild(label(document, 'R'));
		document.body!.appendChild(row);
		document.body!.appendChild(label(document, 'D'));

		// R observes right padding; D observes bottom padding and the row's height.
		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual(['          R', '  AB  C', '', 'D', '']);
	});

	it.each([
		['borderTopWidth', ['─', 'X', '']],
		['borderRightWidth', ['X│', '', '']],
		['borderBottomWidth', ['X', '─', '']],
		['borderLeftWidth', ['│X', '', '']],
	] as const)('draws only the side selected by %s', async (side, lines) => {
		await using ui = await createTestUI({ cols: 8, rows: 3 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.style.borderStyle = 'solid';
		box.style.borderColor = 'rgb(0 0 238)';
		box.style.borderTopWidth = '0px';
		box.style.borderRightWidth = '0px';
		box.style.borderBottomWidth = '0px';
		box.style.borderLeftWidth = '0px';
		box.style[side] = 'medium';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect.poll(() => terminal.screen.getLines()).toEqual(lines);
	});

	it('requires solid to show a border and retains its widths while hidden', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 4 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.style.borderColor = 'rgb(0 0 238)';
		box.style.borderTopWidth = 'medium';
		box.style.borderRightWidth = 'medium';
		box.style.borderBottomWidth = 'medium';
		box.style.borderLeftWidth = 'medium';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['X', '', '', '']);

		box.style.borderStyle = 'solid';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘', '']);

		box.style.borderStyle = 'none';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['X', '', '', '']);
		expect(box.style.borderTopWidth).toBe('medium');
		expect(box.style.borderRightWidth).toBe('medium');
		expect(box.style.borderBottomWidth).toBe('medium');
		expect(box.style.borderLeftWidth).toBe('medium');

		box.style.borderStyle = 'solid';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘', '']);
	});

	it('resolves the default border width to one cell outside the padding', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 6 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.style.borderStyle = 'solid';
		box.style.borderColor = 'rgb(0 0 238)';
		box.style.paddingTop = '1px';
		box.style.paddingRight = '1px';
		box.style.paddingBottom = '1px';
		box.style.paddingLeft = '1px';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual(['┌───┐', '│   │', '│ X │', '│   │', '└───┘', '']);
		// Resolved defaults do not become authored inline declarations.
		expect(box.style.borderTopWidth).toBe('');
	});

	it('inherits color, preserves overrides, and repaints descendants when declarations change or clear', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 2 });
		const { document, terminal } = ui;
		document.body!.style.color = 'rgb(229 229 229)';
		const parent = document.createElement('div');
		parent.style.color = 'rgb(0 205 0)';
		const inherited = label(document, 'A');
		const overridden = label(document, 'B');
		overridden.style.color = 'rgb(0 0 0)';
		parent.appendChild(inherited);
		parent.appendChild(overridden);
		document.body!.appendChild(parent);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['AB', '']);
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject(green);
		expect(terminal.getCell(0, 1).fg).toMatchObject({ r: 0, g: 0, b: 0 });
		expect(inherited.style.color).toBe('');

		parent.style.color = 'rgb(0 0 238)';
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject(blue);
		expect(terminal.getCell(0, 1).fg).toMatchObject({ r: 0, g: 0, b: 0 });

		overridden.style.color = '';
		await expect.poll(() => terminal.getCell(0, 1).fg).toMatchObject(blue);

		parent.style.color = '';
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject({ r: 229, g: 229, b: 229 });
		expect(terminal.getCell(0, 1).fg).toMatchObject({ r: 229, g: 229, b: 229 });

		document.body!.style.color = '';
		await expect.poll(() => terminal.getCell(0, 0).fg).toBeNull();
		expect(terminal.getCell(0, 1).fg).toBeNull();
	});

	it.each([
		['green', { r: 0, g: 128, b: 0 }],
		['#00cd00', green],
		['hsl(240 100% 50%)', { r: 0, g: 0, b: 255 }],
	] as const)('converts %s to a terminal text color', async (color, expected) => {
		await using ui = await createTestUI({ cols: 8, rows: 2 });
		const { document, terminal } = ui;
		const text = label(document, 'X');
		text.style.color = color;
		document.body!.appendChild(text);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['X', '']);
		expect(terminal.getCell(0, 0).fg).toMatchObject(expected);
	});

	it('resolves default and explicit currentColor borders from inherited text color', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 4 });
		const { document, terminal } = ui;
		document.body!.style.color = 'rgb(0 205 0)';
		const box = document.createElement('div');
		box.style.borderStyle = 'solid';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘', '']);
		expect(terminal.getCell(0, 0).fg).toMatchObject(green);
		expect(terminal.getCell(1, 1).fg).toMatchObject(green);

		box.style.borderColor = 'rgb(0 0 238)';
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject(blue);
		expect(terminal.getCell(1, 1).fg).toMatchObject(green);

		box.style.borderColor = 'currentColor';
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject(green);

		document.body!.style.color = 'rgb(0 0 238)';
		await expect.poll(() => terminal.getCell(0, 0).fg).toMatchObject(blue);
		expect(terminal.getCell(1, 1).fg).toMatchObject(blue);
	});

	it('concatenates adjacent text nodes verbatim without inserting gaps inside a span', async () => {
		await using ui = await createTestUI({ cols: 32, rows: 2 });
		const { document, terminal } = ui;
		document.body!.style.gap = '2px';
		const flow = document.createElement('span');
		flow.appendChild(document.createTextNode('  Hello '));
		flow.appendChild(document.createTextNode('   world  '));
		flow.appendChild(document.createTextNode('!'));
		document.body!.appendChild(flow);
		document.body!.appendChild(label(document, '|'));

		await expect.poll(() => terminal.screen.getLines()).toEqual(['  Hello    world  !  |', '']);
	});

	it('wraps nested spans with equal resolved styles as one text flow', async () => {
		await using ui = await createTestUI({ cols: 10, rows: 5 });
		const { document, terminal } = ui;
		document.body!.style.flexDirection = 'column';
		document.body!.style.gap = '1px';
		document.body!.style.color = 'rgb(0 205 0)';
		const flow = document.createElement('span');
		flow.appendChild(document.createTextNode('one '));
		const nested = label(document, 'two three');
		// Different declaration spelling, same resolved color as its parent.
		nested.style.color = 'rgb(0, 205, 0)';
		flow.appendChild(nested);
		flow.appendChild(document.createTextNode(' four'));
		document.body!.appendChild(flow);
		document.body!.appendChild(label(document, '!'));

		await expect
			.poll(() => terminal.screen.getLines())
			.toEqual(['one two', 'three four', '', '!', '']);
		expect(terminal.getCell(1, 0).fg).toMatchObject(green);
	});

	it.each(['span', 'div'] as const)(
		'collects text from a nested %s using the outer inline color',
		async (tagName) => {
			await using ui = await createTestUI({ cols: 20, rows: 2 });
			const { document, terminal } = ui;
			const flow = document.createElement('span');
			flow.style.color = 'rgb(0 205 0)';
			flow.appendChild(document.createTextNode('Hello '));
			const nested = document.createElement(tagName);
			nested.style.color = 'rgb(0 0 238)';
			nested.appendChild(document.createTextNode('world'));
			flow.appendChild(nested);
			flow.appendChild(document.createTextNode('!'));
			document.body!.appendChild(flow);

			await expect.poll(() => terminal.screen.getLines()).toEqual(['Hello world!', '']);
			for (let column = 0; column < 'Hello world!'.length; column++) {
				expect(terminal.getCell(0, column).fg).toMatchObject(green);
			}
		},
	);

	it('draws borders in the terminal-default foreground when no color is set', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 4 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.style.borderStyle = 'solid';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘', '']);
		expect(terminal.getCell(0, 0).fg).toBeNull();

		box.style.borderColor = 'rgb(0 0 238)';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘', '']);
		expect(terminal.getCell(0, 0).fg).toMatchObject(blue);

		box.style.borderColor = '';
		document.body!.appendChild(label(document, '!'));
		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐!', '│X│', '└─┘', '']);
		expect(terminal.getCell(0, 0).fg).toBeNull();
	});

	it('allows terminal-default foreground when every border side has zero width', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 2 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.style.borderStyle = 'solid';
		box.style.borderTopWidth = '0px';
		box.style.borderRightWidth = '0px';
		box.style.borderBottomWidth = '0px';
		box.style.borderLeftWidth = '0px';
		box.appendChild(document.createTextNode('X'));
		document.body!.appendChild(box);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['X', '']);
		expect(terminal.getCell(0, 0).fg).toBeNull();
	});

	it('underlines text and repaints when the decoration clears', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 2 });
		const { document, terminal } = ui;
		const parent = document.createElement('div');
		parent.style.textDecoration = 'underline';
		parent.appendChild(label(document, 'A'));
		document.body!.appendChild(parent);
		document.body!.appendChild(label(document, 'B'));

		await expect.poll(() => terminal.screen.getLines()).toEqual(['AB', '']);
		await expect.poll(() => terminal.getCell(0, 0).underline).toBe('single');
		// The backend spells no underline as the legacy `false`.
		expect(terminal.getCell(0, 1).underline).toBeFalsy();

		parent.style.textDecoration = '';
		await expect.poll(() => terminal.getCell(0, 0).underline).toBeFalsy();
	});

	it('falls back to a plain underline for styled underlines', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 2 });
		const { document, terminal } = ui;
		const parent = document.createElement('div');
		parent.style.textDecoration = 'wavy underline red';
		parent.appendChild(label(document, 'A'));
		document.body!.appendChild(parent);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['A', '']);
		await expect.poll(() => terminal.getCell(0, 0).underline).toBe('single');
	});
});

function label(document: UI['document'], content: string): Element {
	const element = document.createElement('span');
	element.appendChild(document.createTextNode(content));
	return element;
}

describe('adopted stylesheets', () => {
	it('render when a sheet is adopted and when its rules change', async () => {
		await using ui = await createTestUI({ cols: 8, rows: 3 });
		const { document, terminal } = ui;
		const box = document.createElement('div');
		box.className = 'box';
		box.append('X');
		document.body!.append(box);
		await expect.poll(() => terminal.screen.getLines()).toEqual(['X', '', '']);

		const sheet = new CSSStyleSheet();
		sheet.replaceSync('.box { border-style: solid }');
		document.adoptedStyleSheets = [sheet];
		await expect.poll(() => terminal.screen.getLines()).toEqual(['┌─┐', '│X│', '└─┘']);

		sheet.replaceSync('.box { padding-left: 2px }');
		await expect.poll(() => terminal.screen.getLines()).toEqual(['  X', '', '']);
	});
});

describe('control parts', () => {
	it('draws marks, arrows and handles from their pseudo-elements, and follows a page that restyles them', async () => {
		await using ui = await createTestUI({ cols: 24, rows: 3 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<input type="checkbox" checked><input type="radio"><select><option>ab</option></select><textarea cols="3" rows="1"></textarea>';
		await expect.poll(() => terminal.screen.getLines()[0]).toBe('■○ ab ▾     ◢');

		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			input[type=checkbox]:checked::checkmark { content: '[x]' / 'checked'; }
			input[type=radio]::checkmark { content: none; }
			select::picker-icon { display: none; }
			textarea::-webkit-resizer { content: '+'; }
		`);
		document.adoptedStyleSheets = [sheet];
		// A wider mark widens its box, the radio with none keeps a blank cell, and alternative text after the slash
		// doesn't draw.
		await expect.poll(() => terminal.screen.getLines()[0]).toBe('[x]  ab     +');

		// A state change picks the unchecked rule's content again.
		(document.body!.firstChild as unknown as { checked: boolean }).checked = false;
		await expect.poll(() => terminal.screen.getLines()[0]).toBe('□  ab     +');
	});

	it('keeps a mark when a wide neighbor crowds the row', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 1 });
		const { document, terminal } = ui;
		document.body!.innerHTML =
			'<div style="display: flex"><input type="checkbox"><input size="30"></div>';
		await expect.poll(() => terminal.screen.getLines()[0]?.[0]).toBe('□');

		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`input[type=checkbox]::checkmark { content: '[ ]'; }`);
		document.adoptedStyleSheets = [sheet];
		await expect.poll(() => terminal.screen.getLines()[0]?.slice(0, 3)).toBe('[ ]');
	});
});

describe('dependent styles', () => {
	const lime = { r: 0, g: 200, b: 0 };

	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	/** Renders `html` under `css`, and returns a probe for the color of the cell that shows `mark`. */
	async function render(ui: TestUI, { css, html }: { css: string; html: string }) {
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = html;
		await expect.poll(() => terminal.screen.getLines().join('\n')).toContain('H');
		return (mark = 'H') => {
			const lines = terminal.screen.getLines();
			const row = lines.findIndex((line) => line.includes(mark));
			// A missing mark throws, so a poll keeps waiting instead of passing on an empty screen.
			return terminal.getCell(row, lines[row]!.indexOf(mark)).fg;
		};
	}

	it('repaint the next sibling when focus moves onto or off an element', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const fg = await render(ui, {
			css: 'button:focus + .hint { color: rgb(0 200 0) }',
			html: '<button>b</button><span class="hint">H</span>',
		});
		const button = ui.document.querySelector('button') as HTMLElement;
		expect(fg()).not.toMatchObject(lime);
		button.focus();
		await expect.poll(() => fg()).toMatchObject(lime);
		button.blur();
		await expect.poll(() => fg()).not.toMatchObject(lime);
	});

	it('repaint descendants of a focus-within ancestor that are not on the focus path', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const fg = await render(ui, {
			css: '.panel:focus-within .status { color: rgb(0 200 0) }',
			html: '<div class="panel"><button>b</button><span class="status">H</span></div>',
		});
		const button = ui.document.querySelector('button') as HTMLElement;
		button.focus();
		await expect.poll(() => fg()).toMatchObject(lime);
		button.blur();
		await expect.poll(() => fg()).not.toMatchObject(lime);
	});

	it('repaint a child of an element whose :has() argument starts or stops matching', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const fg = await render(ui, {
			css: 'section:has(:focus) > .label { color: rgb(0 200 0) }',
			html: '<section><span class="label">H</span><div><button>b</button></div></section>',
		});
		const button = ui.document.querySelector('button') as HTMLElement;
		button.focus();
		await expect.poll(() => fg()).toMatchObject(lime);
		button.remove();
		await expect.poll(() => fg()).not.toMatchObject(lime);
	});

	it('repaint descendants when an ancestor attribute changes', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const fg = await render(ui, {
			css: '[data-state="open"] .content { color: rgb(0 200 0) }',
			html: '<div class="root"><div><span class="content">H</span></div></div>',
		});
		const root = ui.document.querySelector('.root')!;
		root.setAttribute('data-state', 'open');
		await expect.poll(() => fg()).toMatchObject(lime);
		root.setAttribute('data-state', 'closed');
		await expect.poll(() => fg()).not.toMatchObject(lime);
	});

	it('repaint later siblings when an earlier sibling changes class, moves, or is inserted or removed', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const fg = await render(ui, {
			css: '.selected ~ .item { color: rgb(0 200 0) }',
			html: '<p><span class="first">a</span><span>b</span><span class="item">H</span></p>',
		});
		const { document } = ui;
		const first = document.querySelector('.first')!;
		const item = document.querySelector('.item')!;
		first.classList.add('selected');
		await expect.poll(() => fg()).toMatchObject(lime);
		first.classList.remove('selected');
		await expect.poll(() => fg()).not.toMatchObject(lime);

		const selected = document.createElement('span');
		selected.className = 'selected';
		selected.append('s');
		item.before(selected);
		await expect.poll(() => fg()).toMatchObject(lime);
		// Moving it after the item leaves no .selected before it.
		item.after(selected);
		await expect.poll(() => fg()).not.toMatchObject(lime);
		item.before(selected);
		await expect.poll(() => fg()).toMatchObject(lime);
		selected.remove();
		await expect.poll(() => fg()).not.toMatchObject(lime);
	});
});
