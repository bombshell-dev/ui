import {
	createElement as h,
	useEffect,
	useRef,
	useState,
	type ReactElement,
	type ReactNode,
} from 'react';
import { createRoot, type Container } from 'react-dom/client';
import type {
	ColorValue,
	Element,
	HTMLButtonElement,
	HTMLInputElement,
	KeyboardEvent,
	MouseEvent,
	PointerEvent,
	WheelEvent,
} from '@clack/ui';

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
}

/** The Preact example's task list, written against React's controlled inputs. */
export function App({ tasks: initialTasks = [] }: AppProps): ReactElement {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [hoveredField, setHoveredField] = useState<string | null>(null);
	const [focusedField, setFocusedField] = useState<string | null>(null);
	const [pointer, setPointer] = useState<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = useState<readonly LogEntry[]>([]);
	const [now, setNow] = useState(() => performance.now());
	const app = useRef<Element>(null);
	const nextEntry = useRef(0);
	const draftInput = useRef<HTMLInputElement>(null);
	const tabs = useRef<Partial<Record<Filter, HTMLButtonElement | null>>>({});

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	useEffect(() => {
		const document = app.current?.ownerDocument;
		if (!document) {
			return;
		}
		const record = (text: string, x?: number, y?: number): void => {
			if (x !== undefined && y !== undefined) {
				setPointer([x, y]);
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
			record(`down ${button} ${coords(clientX, clientY)}`, clientX, clientY);
		};
		const onUp = (event: Event): void => {
			const { button, clientX, clientY } = event as PointerEvent;
			record(`up   ${button} ${coords(clientX, clientY)}`, clientX, clientY);
		};
		const onClick = (event: Event): void => {
			const { clientX, clientY } = event as MouseEvent;
			record(`click  ${coords(clientX, clientY)}`, clientX, clientY);
		};
		const onWheel = (event: Event): void => {
			const { deltaY, clientX, clientY } = event as WheelEvent;
			record(`wheel${deltaY < 0 ? '↑' : '↓'} ${coords(clientX, clientY)}`, clientX, clientY);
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
					? BRIGHT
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
			// @types/react types refs with lib.dom; the ref holds the @clack/ui element.
			ref: app as never,
			style: {
				gap: '3px',
				color: 'white',
				paddingTop: '1px',
				paddingBottom: '1px',
				paddingLeft: '2px',
				paddingRight: '2px',
			},
		},
		h(
			'div',
			{ className: 'app', style: { flexDirection: 'column', gap: '1px' } },
			h(
				'div',
				{ style: { gap: '1px' } },
				h('span', { style: { color: 'cyan' } }, 'tasks'),
				h('span', { style: { color: SUBTLE } }, `· ${remaining} left`),
			),
			field(
				'new',
				{
					...hoverable('draft'),
					style: labelStyle(hoveredField === 'draft', focusedField === 'draft'),
					onClick: () => draftInput.current?.focus(),
				},
				h('input', {
					ref: draftInput,
					...hoverable('draft'),
					...fieldRule('draft', draft),
					name: 'draft',
					placeholder: 'what needs doing?',
					value: draft,
					// React's onChange fires on every input event.
					onChange: (event) => {
						setDraft(valueOf(event.currentTarget));
						setTasks((current) => complete(current, 'input'));
					},
					onKeyDown: (event) => {
						if (event.key === 'Enter') {
							add();
						}
					},
				}),
				h('button', { name: 'add', onClick: add }, `${ICON_ADD} add`),
			),
			field(
				'show',
				{
					...hoverable(`tab-${filter}`),
					style: labelStyle(
						hoveredField?.startsWith('tab-') ?? false,
						focusedField?.startsWith('tab-') ?? false,
					),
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
								ref: (button) => {
									// @types/react types the button with lib.dom; it is a @clack/ui button.
									tabs.current[option] = button as unknown as HTMLButtonElement | null;
								},
								// Only the selected tab is in the tab order; arrow keys move between them.
								tabIndex: option === filter ? 0 : -1,
								name: 'filter',
								value: option,
								'aria-pressed': String(option === filter),
								...hoverable(`tab-${option}`),
								style: tabStyle(option === filter, hoveredField === `tab-${option}`),
								onFocus: () => setFocusedField(`tab-${option}`),
								onBlur: () =>
									setFocusedField((current) => (current === `tab-${option}` ? null : current)),
								onClick: () => selectFilter(option),
								onKeyDown: (event) => {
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
				{ className: 'tasks', style: { flexDirection: 'column', paddingLeft: KEYLINE } },
				visible.length === 0
					? h('span', { style: { color: SUBTLE } }, 'nothing here')
					: visible.map((task) =>
							h(
								'div',
								{
									key: task.id,
									className: task.done ? 'task done' : 'task',
									...hoverable(`task-${task.id}`),
									style: { gap: '1px', cursor: 'pointer' },
									// Clicking a checkbox does not toggle it yet, so the whole row does.
									onClick: () => toggle(task.id),
								},
								h('input', {
									type: 'checkbox',
									// Its mark takes the row's color, checked or not.
									style: { color: rowColor(task) },
									name: `task-${task.id}`,
									checked: task.done,
									onChange: () => toggle(task.id),
								}),
								h(
									'span',
									{
										style: {
											color: rowColor(task),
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
			{ className: 'events', style: { flexDirection: 'column' } },
			h(
				'div',
				{ className: 'pointer', style: { gap: '1px' } },
				h('span', { style: { color: SUBTLE } }, 'pointer'),
				coordinate(pointer?.[0]),
				coordinate(pointer?.[1]),
			),
			...log.map((entry) =>
				h('span', { key: entry.id, style: { color: faded(now - entry.at) } }, entry.text),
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
function coordinate(value: number | undefined): ReactNode {
	return h('span', { style: { display: 'flex', backgroundColor: READOUT_FILL } }, padded(value));
}

/** The gray level of the dark terminal background the app's mixes assume. */
const DARK_BACKGROUND = 30;

/** The readout's coordinate fill: the app's white at 0.12 over the terminal's background. */
const READOUT_FILL: ColorValue = whiteOver(0.12);

/** The app's white, fading out with CSS `ease-in` over the log's lifetime. */
function faded(age: number): ColorValue {
	return whiteOver(1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
}

/**
 * White at `opacity` over a dark terminal background, mixed opaque: released tty drops alpha from
 * colors, so the app blends against an assumed background until tty composites.
 */
function whiteOver(opacity: number): ColorValue {
	const level = Math.round(DARK_BACKGROUND + (255 - DARK_BACKGROUND) * opacity);
	return `rgb(${level} ${level} ${level})`;
}

/**
 * CSS `ease-in`, `cubic-bezier(0.42, 0, 1, 1)`: the curve's y where its x is `t`. The curve's x
 * rises monotonically, so bisection finds its parameter.
 * https://drafts.csswg.org/css-easing/#cubic-bezier-easing-functions
 */
function easeIn(t: number): number {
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
	label: string,
	labelProps: Record<string, unknown>,
	...controls: ReactNode[]
): ReactNode {
	return h(
		'div',
		{ style: { gap: '1px' } },
		// A flex box rather than inline text, so the label is a pointer target of its own.
		h(
			'span',
			{
				className: 'label',
				...labelProps,
				style: { display: 'flex', ...(labelProps.style as object) },
			},
			label.padEnd(LABEL_WIDTH),
		),
		...controls,
	);
}

/**
 * A label follows its controls: bold in the accent while one is focused, bold bright white while
 * one or the label itself is hovered, and subtle otherwise.
 */
function labelStyle(
	hovered: boolean,
	focused: boolean,
): { color: ColorValue; fontWeight: 'bold' | 'normal' } {
	return {
		color: focused ? 'accentcolor' : hovered ? '-ansi-bright-white' : SUBTLE,
		fontWeight: focused || hovered ? 'bold' : 'normal',
	};
}

/** Subtle text: the app's white at half opacity. */
const SUBTLE: ColorValue = whiteOver(0.5);

/**
 * The resting rule under fields and tabs, a little darker than SUBTLE text.
 */
const SUBTLE_RULE: ColorValue = 'gray';

/** The rule under a hovered field or tab. */
const BRIGHT: ColorValue = 'white';

interface Rule {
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
function complete(tasks: Task[], event: Task['completesOn']): Task[] {
	if (event === undefined || !tasks.some((task) => !task.done && task.completesOn === event)) {
		return tasks;
	}
	return tasks.map((task) =>
		!task.done && task.completesOn === event ? { ...task, done: true } : task,
	);
}

function rowColor(task: Task): ColorValue {
	return task.done ? SUBTLE : 'white';
}

/** @types/react types controls with lib.dom, which this package does not load. */
function valueOf(control: unknown): string {
	return (control as { value: string }).value;
}

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// React's container type is lib.dom's; @clack/ui implements the members it calls.
	const reactRoot = createRoot(root as unknown as Container);
	reactRoot.render(h(App, props));
	return () => reactRoot.unmount();
}
