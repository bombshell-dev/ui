import type { ColorValue } from '@clack/ui';

// The Preact demo's framework-free pieces, which the Ember template calls as helpers.

export type Filter = 'all' | 'active' | 'done';

export interface Task {
	id: number;
	text: string;
	done: boolean;
	/**
	 * Checks the task off on its own when this happens: `input` when text is typed into the draft,
	 * `tabs` when the filter tabs switch.
	 */
	completesOn?: 'input' | 'tabs';
}

export interface LogEntry {
	id: number;
	text: string;
	at: number;
}

/** How many events the log keeps, newest first. */
export const LOG_LIMIT = 8;
/** How long, in milliseconds, an event takes to fade out of the log. */
export const LOG_LIFETIME = 600;

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
export function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/** Pointer coordinates for the log, in the readout's columns. */
export function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
}

/** The gray level of the dark terminal background the app's mixes assume. */
export const DARK_BACKGROUND = 30;

/** The readout's coordinate fill: the app's white at 0.12 over the terminal's background. */
export const READOUT_FILL: ColorValue = whiteOver(0.12);

/** The app's white, fading out with CSS `ease-in` over the log's lifetime. */
export function faded(age: number): ColorValue {
	return whiteOver(1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
}

/**
 * White at `opacity` over a dark terminal background, mixed opaque: released tty drops alpha from
 * colors, so the app blends against an assumed background until tty composites.
 */
export function whiteOver(opacity: number): ColorValue {
	const level = Math.round(DARK_BACKGROUND + (255 - DARK_BACKGROUND) * opacity);
	return `rgb(${level} ${level} ${level})`;
}

/**
 * CSS `ease-in`, `cubic-bezier(0.42, 0, 1, 1)`: the curve's y where its x is `t`. The curve's x
 * rises monotonically, so bisection finds its parameter.
 * https://drafts.csswg.org/css-easing/#cubic-bezier-easing-functions
 */
export function easeIn(t: number): number {
	const bezier = (u: number, p1: number, p2: number): number =>
		3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u ** 2 * p2 + u ** 3;
	let low = 0;
	let high = 1;
	for (let i = 0; i < 20; i++) {
		const mid = (low + high) / 2;
		if (bezier(mid, 0.42, 1) < t) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return bezier((low + high) / 2, 0, 1);
}

export const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

/**
 * The tab a key moves to from `option`: the arrows step and wrap, Home and End jump to the ends.
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
export function adjacentFilter(option: Filter, key: string): Filter | undefined {
	const index = FILTERS.indexOf(option);
	switch (key) {
		case 'ArrowLeft':
			return FILTERS[(index + FILTERS.length - 1) % FILTERS.length];
		case 'ArrowRight':
			return FILTERS[(index + 1) % FILTERS.length];
		case 'Home':
			return FILTERS[0];
		case 'End':
			return FILTERS.at(-1);
		default:
			return undefined;
	}
}

/** Nerd Font `nf-fa-plus`. */
export const ICON_ADD = '\uf067';

/** Labels are padded to one width so every control starts on the same column. */
export const LABEL_WIDTH = 5;

/** The column controls start on: the label plus the one-cell gap after it. */
export const KEYLINE = `${LABEL_WIDTH + 1}px` as const;

/**
 * A label follows its controls: bold in the accent while one is focused, bold bright white while
 * one or the label itself is hovered, and subtle otherwise.
 */
export function labelStyle(
	hovered: boolean,
	focused: boolean,
): { color: ColorValue; fontWeight: 'bold' | 'normal' } {
	return {
		color: focused ? 'accentcolor' : hovered ? '-ansi-bright-white' : SUBTLE,
		fontWeight: focused || hovered ? 'bold' : 'normal',
	};
}

/** Subtle text: the app's white at half opacity. */
export const SUBTLE: ColorValue = whiteOver(0.5);

/**
 * The resting rule under fields and tabs, a little darker than SUBTLE text.
 */
export const SUBTLE_RULE: ColorValue = 'gray';

/** The rule under a hovered field or tab. */
export const BRIGHT: ColorValue = 'white';

export interface Rule {
	borderStyle: 'solid';
	borderColor: ColorValue;
	borderTopWidth: '0px';
	borderRightWidth: '0px';
	borderLeftWidth: '0px';
	borderBottomWidth: 'thin';
}

/**
 * A thin bottom border, which a terminal draws as an underline across the box's bottom row, so it
 * takes no space. Every other side's width is zeroed, since border widths start at one cell.
 */
export function rule(color: ColorValue): Rule {
	return {
		borderStyle: 'solid',
		borderColor: color,
		borderTopWidth: '0px',
		borderRightWidth: '0px',
		borderLeftWidth: '0px',
		borderBottomWidth: 'thin',
	};
}

/**
 * Inactive tabs sit flat on a subtle rule, and their rule and text brighten while hovered. The
 * selected tab keeps the button's accent fill with no rule, and its text stays AccentColorText even
 * once clicking it has focused it, where the UA's focused-button text would otherwise turn it white.
 */
export function tabStyle(
	selected: boolean,
	hovered: boolean,
): Partial<Rule> & { backgroundColor?: ColorValue; color?: ColorValue } {
	if (selected) {
		return { color: 'accentcolortext' };
	}
	return {
		...rule(hovered ? BRIGHT : SUBTLE_RULE),
		backgroundColor: 'transparent',
		color: hovered ? BRIGHT : SUBTLE,
	};
}

/** `tasks` with every unfinished task that completes on `event` checked off. */
export function complete(tasks: Task[], event: Task['completesOn']): Task[] {
	if (event === undefined || !tasks.some((task) => !task.done && task.completesOn === event)) {
		return tasks;
	}
	return tasks.map((task) =>
		!task.done && task.completesOn === event ? { ...task, done: true } : task,
	);
}

export function rowColor(task: Task): ColorValue {
	return task.done ? SUBTLE : 'white';
}

/** A style attribute's text from a camelCase style object, which Ember sets as the attribute. */
export function css(style: object): string {
	return Object.entries(style)
		.filter(([, value]) => value !== undefined && value !== '')
		.map(
			([key, value]) =>
				`${key.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value}`,
		)
		.join('; ');
}
