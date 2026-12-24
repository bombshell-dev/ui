import { createHash } from 'node:crypto';

// Text is set in a font that measures like a terminal (font.ts). In most groups 1px is one cell, so that their numbers
// read as cells.
export const W = 80;
export const H = 24;
export type Cell = readonly [width: number, height: number];
export const base = ([w, h]: Cell): string =>
	`html,body{display:block;margin:0;padding:0}div{display:block}html{width:${W * w}px;height:${H * h}px;font:${h}px cells}`;

/** Every element of html with an id is compared, by its bounding box. No other attribute may have an id's value. */
export type Case = [group: string, name: string, css: string, html: string];

/** A `<name>.cases.ts` module. Chrome's boxes for it are recorded in `<name>.json`. */
export interface Group {
	cases: Case[];
	/** A cell's size in px, [1, 1] by default. */
	cell?: Cell;
	/** Names of cases known to differ. One that starts to match fails the test until it leaves this list. */
	gaps?: ReadonlySet<string>;
	/** Random cases. The first 300 of seed 1 are recorded; `--fuzz <seed>` records and compares others. */
	generated?(count: number, seed?: number): Case[];
}

/** What a recording was made from. It heads the recording, so one made from other cases is refused. */
export const signature = (list: Case[], cell: Cell = [1, 1]): string =>
	createHash('sha256').update(JSON.stringify([W, H, base(cell), ...list.map(([, , css, html]) => [css, html])])).digest('hex').slice(0, 16);

export const recorded = (g: Group): Case[] => [...g.cases, ...(g.generated?.(300) ?? [])];
