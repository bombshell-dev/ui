/**
 * The CSS px in one terminal cell, across and down, as bombshell-dev/tty#201 sets it: an 80 by 24 terminal is a 640
 * by 384 px viewport. It never follows the font's real size, so the same styles lay out the same in every terminal.
 */
export const CELL = { width: 8, height: 16 } as const;
