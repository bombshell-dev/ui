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
	 * Whether the terminal is dark, as `(prefers-color-scheme: dark)` reports it, for the event log's
	 * fade, which steps an inline color in JS. `mount` passes the query, and the app follows its
	 * changes. Without one, the app assumes a dark terminal.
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
	const [pointer, setPointer] = useState<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = useState<readonly LogEntry[]>([]);
	const [dark, setDark] = useState(() => darkScheme?.matches ?? true);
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
		{ ref: app, class: 'demo' },
		h(
			'div',
			{ class: 'app' },
			h(
				'div',
				{ class: 'title' },
				h('span', { class: 'name' }, 'tasks'),
				h('span', { class: 'subtle' }, `· ${remaining} left`),
			),
			field(
				{ text: 'new', onClick: () => draftInput.current?.focus() },
				h('input', {
					ref: draftInput,
					// Stands in for `:not(:placeholder-shown)`, which follows the `value` attribute.
					class: draft === '' ? undefined : 'filled',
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
				{ text: 'show', onClick: () => tabs.current[filter]?.focus() },
				// The tabs sit flush against each other.
				h(
					'div',
					{ class: 'tabs' },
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
				{ class: 'tasks' },
				visible.length === 0
					? h('span', { class: 'subtle' }, 'nothing here')
					: visible.map((task) =>
							h(
								'div',
								{
									key: task.id,
									class: task.done ? 'task done' : 'task',
									// Clicking a checkbox does not toggle it yet, so the whole row does.
									onClick: () => toggle(task.id),
								},
								h('input', {
									type: 'checkbox',
									name: `task-${task.id}`,
									checked: task.done,
									onChange: () => toggle(task.id),
								}),
								h('span', {}, task.text),
							),
						),
			),
			h('div', { class: 'hints' }, hint('↵', 'add'), hint('←→', 'tabs'), hint('^c', 'quit')),
		),
		h(
			'div',
			{ class: 'events' },
			h(
				'div',
				{ class: 'pointer' },
				h('span', { class: 'subtle' }, 'pointer'),
				coordinate(pointer?.[0]),
				coordinate(pointer?.[1]),
			),
			...log.map((entry) =>
				h('span', { key: entry.id, style: { color: faded(dark, now - entry.at) } }, entry.text),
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
function coordinate(value: number | undefined): ComponentChildren {
	return h('span', { class: 'coordinate' }, padded(value));
}

/** The app's ink, fading out with CSS `ease-in` over the log's lifetime. */
function faded(dark: boolean, age: number): ColorValue {
	return ink(dark, 1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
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

/** A keyboard shortcut: its keys in a `kbd`, then what they do. */
function hint(keys: string, action: string): ComponentChildren {
	return h('span', { class: 'hint' }, h('kbd', {}, keys), h('span', { class: 'subtle' }, action));
}

/** Labels are padded to one width so every control starts on the same column (app.css's `.tasks`). */
const LABEL_WIDTH = 5;

/** A row with a label in the left gutter and its controls on the keyline. */
function field(
	{ text, ...labelProps }: { text: string } & Record<string, unknown>,
	...controls: ComponentChildren[]
): ComponentChildren {
	return h(
		'div',
		{ class: 'field' },
		h('span', { class: 'label', ...labelProps }, text.padEnd(LABEL_WIDTH)),
		...controls,
	);
}

/**
 * The event log's ink, which fades in JS: white on dark terminals, black on light ones, at an
 * opacity that tty blends over the terminal's background. The rest of the app's colors are in
 * app.css, which picks its ink with `light-dark()`.
 */
function ink(dark: boolean, opacity: number): ColorValue {
	const channels = dark ? '255 255 255' : '0 0 0';
	return `rgb(${channels} / ${opacity.toFixed(2)})`;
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

/* oxlint-disable bombshell-dev/exported-function-async -- Preact renders synchronously. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// Preact's container type is lib.dom's; @clack/ui implements the members it calls.
	const container = root as unknown as ContainerNode;
	const darkScheme = root.ownerDocument.defaultView?.matchMedia('(prefers-color-scheme: dark)');
	render(h(App, { darkScheme, ...props }), container);
	return () => render(null, container);
}
