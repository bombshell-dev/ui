import { h, render, type ComponentChildren, type ContainerNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ColorValue, Element } from '@clack/ui';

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

export interface AppProps {
	tasks?: Task[];
	/**
	 * Whether the terminal is dark, as `(prefers-color-scheme: dark)` reports it. `mount` passes the
	 * query, and the app follows its changes. Without one, the app assumes a dark terminal.
	 */
	darkScheme?: MediaQueryList;
}

/** The `MediaQueryList` members the app reads. */
interface MediaQueryList {
	readonly matches: boolean;
	addEventListener(type: 'change', listener: () => void): void;
	removeEventListener(type: 'change', listener: () => void): void;
}

/** A small task list that leans on Preact's controlled inputs, keyed lists, and conditionals. */
export function App({ tasks: initialTasks = [], darkScheme }: AppProps) {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [hoveredField, setHoveredField] = useState<string | null>(null);
	const [focusedField, setFocusedField] = useState<string | null>(null);
	const [pointer, setPointer] = useState<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = useState<readonly LogEntry[]>([]);
	const [dark, setDark] = useState(() => darkScheme?.matches ?? true);
	const ink = dark ? DARK : LIGHT;
	const [now, setNow] = useState(() => performance.now());
	const app = useRef<Element>(null);
	const nextEntry = useRef(0);
	const draftInput = useRef<HTMLInputElement>(null);
	const tabs = useRef<Partial<Record<Filter, HTMLButtonElement | null>>>({});

	// Follow the terminal between light and dark.
	useEffect(() => {
		if (!darkScheme) {
			return;
		}
		const update = (): void => setDark(darkScheme.matches);
		update();
		darkScheme.addEventListener('change', update);
		return () => darkScheme.removeEventListener('change', update);
	}, [darkScheme]);

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	useEffect(() => {
		const document = app.current?.ownerDocument;
		if (!document) {
			return;
		}
		const record = (text: string, point?: readonly [x: number, y: number]): void => {
			if (point) {
				setPointer(point);
			}
			const at = performance.now();
			const id = nextEntry.current++;
			setNow(at);
			setLog((entries) => [{ id, text, at }, ...entries].slice(0, LOG_LIMIT));
		};
		const onMove = (event: Event): void => {
			const { clientX, clientY } = event as PointerEvent;
			setPointer([clientX, clientY]);
		};
		const onDown = (event: Event): void => {
			const { button, clientX, clientY } = event as PointerEvent;
			record(`down ${button} ${coords(clientX, clientY)}`, [clientX, clientY]);
		};
		const onUp = (event: Event): void => {
			const { button, clientX, clientY } = event as PointerEvent;
			record(`up   ${button} ${coords(clientX, clientY)}`, [clientX, clientY]);
		};
		const onClick = (event: Event): void => {
			const { clientX, clientY } = event as MouseEvent;
			record(`click  ${coords(clientX, clientY)}`, [clientX, clientY]);
		};
		const onWheel = (event: Event): void => {
			const { deltaY, clientX, clientY } = event as WheelEvent;
			record(`wheel${deltaY < 0 ? '↑' : '↓'} ${coords(clientX, clientY)}`, [clientX, clientY]);
		};
		const onKey = (event: Event): void => {
			record(`key  ${(event as KeyboardEvent).key}`);
		};
		const listeners: [string, (event: Event) => void][] = [
			['pointermove', onMove],
			['pointerdown', onDown],
			['pointerup', onUp],
			['click', onClick],
			['wheel', onWheel],
			['keydown', onKey],
		];
		for (const [type, listener] of listeners) {
			document.addEventListener(type, listener);
		}
		return () => {
			for (const [type, listener] of listeners) {
				document.removeEventListener(type, listener);
			}
		};
	}, []);

	// While any entry is still fading, step the fade on each animation frame and drop the entries
	// that have faded out.
	const fading = log.length > 0;
	useEffect(() => {
		const window = app.current?.ownerDocument.defaultView;
		if (!fading || !window) {
			return;
		}
		let frame = window.requestAnimationFrame(function step(timestamp) {
			setNow(timestamp);
			setLog((entries) => entries.filter((entry) => timestamp - entry.at < LOG_LIFETIME));
			frame = window.requestAnimationFrame(step);
		});
		return () => window.cancelAnimationFrame(frame);
	}, [fading]);

	const remaining = tasks.filter((task) => !task.done).length;
	// Newest first, with finished tasks sinking to the bottom.
	const visible = tasks
		.filter((task) => (filter === 'all' ? true : filter === 'done' ? task.done : !task.done))
		.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);

	function add() {
		const text = draft.trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
		setTasks([...tasks, { id, text, done: false }]);
		setDraft('');
	}

	/** Tracks the pointer over a field or tab, whose rule brightens while it is hovered. */
	function hoverable(name: string): {
		onPointerEnter: () => void;
		onPointerLeave: () => void;
	} {
		return {
			onPointerEnter: () => setHoveredField(name),
			onPointerLeave: () => setHoveredField((current) => (current === name ? null : current)),
		};
	}

	/**
	 * A field's rule: the accent while focused, solid white while hovered or holding a value, and
	 * subtle gray while it shows its placeholder.
	 */
	function fieldRule(
		name: string,
		value: string,
	): { style: Rule; onFocus: () => void; onBlur: () => void } {
		const color =
			focusedField === name
				? 'accentcolor'
				: hoveredField === name || value !== ''
					? ink.bright
					: SUBTLE_RULE;
		return {
			style: rule(color),
			onFocus: () => setFocusedField(name),
			onBlur: () => setFocusedField((current) => (current === name ? null : current)),
		};
	}

	function toggle(id: number) {
		setTasks(tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
	}

	function selectFilter(next: Filter) {
		if (next !== filter) {
			setFilter(next);
			setTasks((current) => complete(current, 'tabs'));
		}
	}

	return h(
		'div',
		{
			ref: app,
			style: {
				gap: '3px',
				paddingTop: '1px',
				paddingBottom: '1px',
				paddingLeft: '2px',
				paddingRight: '2px',
			},
		},
		h(
			'div',
			{ class: 'app', style: { flexDirection: 'column', gap: '1px' } },
			h(
				'div',
				{ style: { gap: '1px' } },
				h('span', { style: { color: 'cyan' } }, 'tasks'),
				h('span', { style: { color: ink.subtle } }, `· ${remaining} left`),
			),
			field(
				{
					text: 'new',
					...hoverable('draft'),
					style: labelStyle(ink, {
						hovered: hoveredField === 'draft',
						focused: focusedField === 'draft',
					}),
					onClick: () => draftInput.current?.focus(),
				},
				h('input', {
					ref: draftInput,
					...hoverable('draft'),
					...fieldRule('draft', draft),
					name: 'draft',
					placeholder: 'what needs doing?',
					value: draft,
					onInput: (event: Event) => {
						setDraft((event.currentTarget as HTMLInputElement).value);
						setTasks((current) => complete(current, 'input'));
					},
					onKeyDown: (event: KeyboardEvent) => {
						if (event.key === 'Enter') {
							add();
						}
					},
				}),
				h('button', { name: 'add', onClick: add }, `${ICON_ADD} add`),
			),
			field(
				{
					text: 'show',
					...hoverable(`tab-${filter}`),
					style: labelStyle(ink, {
						hovered: hoveredField?.startsWith('tab-') ?? false,
						focused: focusedField?.startsWith('tab-') ?? false,
					}),
					onClick: () => tabs.current[filter]?.focus(),
				},
				// The tabs sit flush against each other.
				h(
					'div',
					{},
					...FILTERS.map((option) =>
						h(
							'button',
							{
								key: option,
								ref: (button: HTMLButtonElement | null) => {
									tabs.current[option] = button;
								},
								// Only the selected tab is in the tab order; arrow keys move between them.
								tabindex: option === filter ? '0' : '-1',
								name: 'filter',
								value: option,
								'aria-pressed': String(option === filter),
								...hoverable(`tab-${option}`),
								style: tabStyle(ink, {
									selected: option === filter,
									hovered: hoveredField === `tab-${option}`,
								}),
								onFocus: () => setFocusedField(`tab-${option}`),
								onBlur: () =>
									setFocusedField((current) => (current === `tab-${option}` ? null : current)),
								onClick: () => selectFilter(option),
								onKeyDown: (event: KeyboardEvent) => {
									const next = adjacentFilter(option, event.key);
									if (next) {
										event.preventDefault();
										selectFilter(next);
										tabs.current[next]?.focus();
									}
								},
							},
							option,
						),
					),
				),
			),
			h(
				'div',
				{ class: 'tasks', style: { flexDirection: 'column', paddingLeft: KEYLINE } },
				visible.length === 0
					? h('span', { style: { color: ink.subtle } }, 'nothing here')
					: visible.map((task) =>
							h(
								'div',
								{
									key: task.id,
									class: task.done ? 'task done' : 'task',
									...hoverable(`task-${task.id}`),
									style: { gap: '1px', cursor: 'pointer' },
									// Clicking a checkbox does not toggle it yet, so the whole row does.
									onClick: () => toggle(task.id),
								},
								h('input', {
									type: 'checkbox',
									// Its mark takes the row's color, checked or not.
									style: { color: rowColor(ink, task) },
									name: `task-${task.id}`,
									checked: task.done,
									onChange: () => toggle(task.id),
								}),
								h(
									'span',
									{
										style: {
											color: rowColor(ink, task),
											textDecoration: task.done ? 'line-through' : '',
											fontWeight: hoveredField === `task-${task.id}` ? 'bold' : 'normal',
										},
									},
									task.text,
								),
							),
						),
			),
		),
		h(
			'div',
			{ class: 'events', style: { flexDirection: 'column' } },
			h(
				'div',
				{ class: 'pointer', style: { gap: '1px' } },
				h('span', { style: { color: ink.subtle } }, 'pointer'),
				coordinate(ink, pointer?.[0]),
				coordinate(ink, pointer?.[1]),
			),
			...log.map((entry) =>
				h('span', { key: entry.id, style: { color: faded(ink, now - entry.at) } }, entry.text),
			),
		),
	);
}

interface LogEntry {
	id: number;
	text: string;
	at: number;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/** How long, in milliseconds, an event takes to fade out of the log. */
const LOG_LIFETIME = 600;

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/** Pointer coordinates for the log, in the readout's columns. */
function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
}

/** One coordinate of the readout, on a subtle fill. */
function coordinate(ink: Ink, value: number | undefined): ComponentChildren {
	return h('span', { style: { display: 'flex', backgroundColor: ink.alpha(0.12) } }, padded(value));
}

/** The app's ink, fading out with CSS `ease-in` over the log's lifetime. */
function faded(ink: Ink, age: number): ColorValue {
	return ink.alpha(1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
}

/**
 * CSS `ease-in`, `cubic-bezier(0.42, 0, 1, 1)`: the curve's y where its x is `t`. The curve's x
 * rises monotonically, so bisection finds its parameter.
 * https://drafts.csswg.org/css-easing/#cubic-bezier-easing-functions
 */
function easeIn(t: number): number {
	const bezier = (u: number, [p1, p2]: readonly [number, number]): number =>
		3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u ** 2 * p2 + u ** 3;
	let low = 0;
	let high = 1;
	for (let i = 0; i < 20; i++) {
		const mid = (low + high) / 2;
		if (bezier(mid, [0.42, 1]) < t) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return bezier((low + high) / 2, [0, 1]);
}

const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

/**
 * The tab a key moves to from `option`: the arrows step and wrap, Home and End jump to the ends.
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
function adjacentFilter(option: Filter, key: string): Filter | undefined {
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
const ICON_ADD = '\uf067';

/** Labels are padded to one width so every control starts on the same column. */
const LABEL_WIDTH = 5;

/** The column controls start on: the label plus the one-cell gap after it. */
const KEYLINE = `${LABEL_WIDTH + 1}px` as const;

/** A row with a label in the left gutter and its controls on the keyline. */
function field(
	{ text, ...labelProps }: { text: string } & Record<string, unknown>,
	...controls: ComponentChildren[]
): ComponentChildren {
	return h(
		'div',
		{ style: { gap: '1px' } },
		// A flex box rather than inline text, so the label is a pointer target of its own.
		h(
			'span',
			{
				class: 'label',
				...labelProps,
				style: { display: 'flex', ...(labelProps.style as object) },
			},
			text.padEnd(LABEL_WIDTH),
		),
		...controls,
	);
}

/**
 * A label follows its controls: bold in the accent while one is focused, bold in the terminal's
 * own text color while one or the label itself is hovered, and subtle otherwise.
 */
function labelStyle(
	ink: Ink,
	{ hovered, focused }: { hovered: boolean; focused: boolean },
): { color?: ColorValue; fontWeight: 'bold' | 'normal' } {
	return {
		color: focused ? 'accentcolor' : hovered ? undefined : ink.subtle,
		fontWeight: focused || hovered ? 'bold' : 'normal',
	};
}

/**
 * The ink the app draws subtle text, rules and fills with: white on dark terminals, black on light
 * ones. Translucent ink is the same color at a lower opacity, which tty blends over what is behind
 * it. Body text sets no color at all, so it stays the terminal's own, even on a terminal that
 * doesn't report its background and so can't say whether it's dark.
 */
interface Ink {
	/** Subtle text: the ink at half opacity. */
	subtle: ColorValue;
	/** The rule under a hovered or filled field or tab. */
	bright: ColorValue;
	/** The ink at an opacity from 0 to 1. */
	alpha(opacity: number): ColorValue;
}

function inkFrom({ channels, named }: { channels: string; named: ColorValue }): Ink {
	const alpha = (opacity: number): ColorValue => `rgb(${channels} / ${opacity.toFixed(2)})`;
	return { subtle: `rgb(${channels} / 0.5)`, bright: named, alpha };
}

const DARK = inkFrom({ channels: '255 255 255', named: 'white' });
const LIGHT = inkFrom({ channels: '0 0 0', named: 'black' });

/**
 * The resting rule under fields and tabs. Terminals draw underline colors opaque, so this is a
 * solid gray rather than the subtle ink.
 */
const SUBTLE_RULE: ColorValue = 'gray';

interface Rule {
	outlineStyle: 'none';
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
function rule(color: ColorValue): Rule {
	return {
		// The rule turns the accent on focus, in place of the user agent's focus ring.
		outlineStyle: 'none',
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
function tabStyle(
	ink: Ink,
	{ selected, hovered }: { selected: boolean; hovered: boolean },
): Partial<Rule> & { backgroundColor?: ColorValue; color?: ColorValue } {
	if (selected) {
		return { color: 'accentcolortext', outlineStyle: 'none' };
	}
	return {
		...rule(hovered ? ink.bright : SUBTLE_RULE),
		backgroundColor: 'transparent',
		color: hovered ? undefined : ink.subtle,
	};
}

/** `tasks` with every unfinished task that completes on `event` checked off. */
function complete(tasks: Task[], event: Task['completesOn']): Task[] {
	if (event === undefined || !tasks.some((task) => !task.done && task.completesOn === event)) {
		return tasks;
	}
	return tasks.map((task) =>
		!task.done && task.completesOn === event ? { ...task, done: true } : task,
	);
}

function rowColor(ink: Ink, task: Task): ColorValue | undefined {
	return task.done ? ink.subtle : undefined;
}

/* oxlint-disable bombshell-dev/exported-function-async -- Preact renders synchronously. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// Preact's container type is lib.dom's; @clack/ui implements the members it calls.
	const container = root as unknown as ContainerNode;
	const darkScheme = root.ownerDocument.defaultView?.matchMedia('(prefers-color-scheme: dark)');
	render(h(App, { darkScheme, ...props }), container);
	return () => render(null, container);
}
