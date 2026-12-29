/** CSS px in one terminal cell, across and down, whatever the font. An 80 by 24 terminal is 640 by 384px. */
export const CELL = { width: 8, height: 16 } as const;

/** CSS px in one of each length unit. The font is 16px, and `lh` is the one row a line takes. */
export const LENGTH_UNITS = {
	px: 1,
	ch: 8,
	ex: 8,
	lh: 16,
	cap: 16,
	em: 16,
	ic: 16,
	rch: 8,
	rex: 8,
	rlh: 16,
	rcap: 16,
	rem: 16,
	ric: 16,
	in: 96,
	cm: 96 / 2.54,
	mm: 96 / 25.4,
	Q: 96 / 101.6,
	pt: 96 / 72,
	pc: 16,
} as const;
