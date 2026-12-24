// A cell of 8 by 16 px, as the engine has it by default: the cases of other groups with every length times 8, which makes
// it one column across and half a row down. Borders are given in whole cells, the least the engine makes them.
import * as atoms from './atoms.cases.ts';
import * as base from './base.cases.ts';
import type { Case, Cell } from './case.ts';
import * as columns from './columns.cases.ts';
import * as flexwrap from './flexwrap.cases.ts';
import * as floats from './floats.cases.ts';
import * as grid from './grid.cases.ts';
import * as panels from './panels.cases.ts';
import * as pseudo from './pseudo.cases.ts';
import * as table from './table.cases.ts';
import * as text from './text.cases.ts';
import * as valign from './valign.cases.ts';

export const cell: Cell = [8, 16];
const lengths = (s: string): string => s
	.replace(/border(-top|-right|-bottom|-left)?:(\d+)px solid/g, (_, side, n) =>
		side ? `border${side}:${n * (/t$/.test(side) ? 8 : 16)}px solid` : `border:solid;border-width:${n * 16}px ${n * 8}px`)
	.replace(/([\d.]+)px/g, (m, n, at, all) => /border[a-z-]*:[^;]*$/.test(all.slice(0, at)) ? m : `${Number(n) * 8}px`);
const scale = ([group, name, css, html]: Case): Case => [group, name, lengths(css), html.replace(/style="([^"]*)"/g, (_, s) => `style="${lengths(s)}"`)];

export const cases: Case[] = [
	...[base, atoms, valign, columns, flexwrap, floats, grid, pseudo, table, text, panels].flatMap((g) => g.cases).map(scale),
	['units', 'ch and em', '#p{padding:1em 2ch;gap:1em}#p,#q{display:flex}#a{width:10ch;height:2em}', '<div id=p><div id=a>a</div><div id=b>b</div></div>'],
	['units', 'fractions of a cell', '#p{display:flex;padding:4px 3px;gap:5px}#a{width:21px;height:9px}', '<div id=p><div id=a>a</div><div id=b>bcd</div></div>'],
	['units', 'line of text in a box of odd height', '#p{display:flex;align-items:center;height:57px}', '<div id=p><div id=a>abc</div></div>'],
];
const matches = new Set([
	'middle around taller text',
	'break-after, then the padding of its parent',
	'column wrap: intrinsic width with items that flex',
]);
export const gaps = new Set([
	...[...base.gaps, ...columns.gaps, ...flexwrap.gaps, ...floats.gaps, ...grid.gaps, ...pseudo.gaps, ...table.gaps, ...text.gaps].filter((n) => !matches.has(n)),
	'break-before: avoid',
]);

export const generated = (count: number, seed = 1): Case[] => {
	const groups = [base, atoms, valign, columns, flexwrap, floats, grid, pseudo, table, text];
	const each = Math.ceil(count / groups.length);
	return groups.flatMap((g) => g.generated(each, seed)).slice(0, count).map(scale);
};
