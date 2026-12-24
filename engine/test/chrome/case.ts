// 1px is one cell, and text is set in a font that measures like a terminal (font.ts).
export const W = 80;
export const H = 24;
export const BASE = 'html,body{display:block;margin:0;padding:0}div{display:block}html{width:80px;height:24px;font:1px cells}';

/** Every element of html with an id is compared, by its bounding box. */
export type Case = [group: string, name: string, css: string, html: string];

/** A `<name>.cases.ts` module. Chrome's boxes for it are recorded in `<name>.json`. */
export interface Group {
	cases: Case[];
	/** Names of cases known to differ. One that starts to match fails the test until it leaves this list. */
	gaps?: ReadonlySet<string>;
	/** Random cases. The first 300 of seed 1 are recorded; `--fuzz <seed>` records and compares others. */
	generated?(count: number, seed?: number): Case[];
}

export const recorded = (g: Group): Case[] => [...g.cases, ...(g.generated?.(300) ?? [])];
