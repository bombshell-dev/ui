import { h, render, type ContainerNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Element } from '@clack/ui';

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

const styles = `
main {
	--subtle: rgb(255 255 255 / 0.5);
	--rule: gray;
	display: flex;
	gap: 3ch;
	padding: 1lh 2ch;
	color: white;
}

/* Labels share a column, so every control starts on the same one. */
.app {
	display: grid;
	grid-template-columns: auto auto;
	gap: 1lh 1ch;
	align-content: start;
}
h1 { margin: 0; color: AccentColor; font-size: 1em; font-weight: normal }
.left, .empty { color: var(--subtle) }

/* A label follows its controls, which come next to it. */
label { color: var(--subtle) }
label:hover, label:has(+ .controls :is(input, .tab):hover) { color: -ansi-bright-white; font-weight: bold }
label:has(+ .controls :is(input, .tab):focus) { color: AccentColor; font-weight: bold }

.controls { display: flex }
.draft { gap: 1ch }

/* One row tall, so the rule underlines it. */
input[name=draft], .tab[aria-pressed=false] {
	box-sizing: border-box;
	height: 1lh;
	border-bottom: 1px solid var(--rule);
}
input[name=draft] { width: 22ch }
input[name=draft]:not(:placeholder-shown), input[name=draft]:hover, label:hover + .controls input { border-color: white }
input[name=draft]:focus { border-color: AccentColor }

/* The selected tab is a plain button, hover and focus included. */
.tab[aria-pressed=false] { background-color: transparent; color: var(--subtle) }
.tab[aria-pressed=false]:hover { border-color: white; color: white }

ul { grid-column: 2; margin: 0; padding: 0; list-style: none }
.task { display: flex; gap: 1ch; width: fit-content; cursor: pointer }
.task:hover span { font-weight: bold }
.done { color: var(--subtle) }
.done span { text-decoration: line-through }
.task input::checkmark { color: inherit }

output { background-color: rgb(255 255 255 / 0.12) }
.pointer { display: flex; gap: 1ch }
.pointer span { color: var(--subtle) }
.events { white-space: pre }
.event { animation: fade 600ms ease-in forwards }
@keyframes fade { to { opacity: 0 } }
`;

/** A small task list that leans on Preact's controlled inputs, keyed lists, and conditionals. */
export function App({ tasks: initialTasks = [] }: AppProps) {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [pointer, setPointer] = useState<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = useState<readonly LogEntry[]>([]);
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
		const timers = new Set<NodeJS.Timeout>();
		const record = (text: string, x?: number, y?: number): void => {
			if (x !== undefined && y !== undefined) {
				setPointer([x, y]);
			}
			const id = nextEntry.current++;
			setLog((entries) => [{ id, text }, ...entries].slice(0, LOG_LIMIT));
			timers.add(
				setTimeout(
					() => setLog((entries) => entries.filter((entry) => entry.id !== id)),
					LOG_LIFETIME,
				),
			);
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
			timers.forEach(clearTimeout);
			for (const [type, listener] of listeners) {
				document.removeEventListener(type, listener);
			}
		};
	}, []);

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
		'main',
		{ ref: app },
		h('style', {}, styles),
		h(
			'div',
			{ class: 'app' },
			h('h1', {}, 'tasks'),
			h('div', { class: 'left' }, `· ${remaining} left`),
			h('label', { onClick: () => draftInput.current?.focus() }, 'new'),
			h(
				'div',
				{ class: 'controls draft' },
				h('input', {
					ref: draftInput,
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
			h('label', { onClick: () => tabs.current[filter]?.focus() }, 'show'),
			h(
				'div',
				{ class: 'controls' },
				...FILTERS.map((option) =>
					h(
						'button',
						{
							key: option,
							ref: (button: HTMLButtonElement | null) => {
								tabs.current[option] = button;
							},
							class: 'tab',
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
			h(
				'ul',
				{},
				visible.length === 0
					? h('li', { class: 'empty' }, 'nothing here')
					: visible.map((task) =>
							h(
								'li',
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
		),
		h(
			'div',
			{ class: 'events' },
			h(
				'div',
				{ class: 'pointer' },
				h('span', {}, 'pointer'),
				h('output', {}, padded(pointer?.[0])),
				h('output', {}, padded(pointer?.[1])),
			),
			...log.map(({ id, text }) => h('div', { key: id, class: 'event' }, text)),
		),
	);
}

interface LogEntry {
	id: number;
	text: string;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/** How long, in milliseconds, an event stays in the log: a little longer than its `fade` animation. */
const LOG_LIFETIME = 700;

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/** Pointer coordinates for the log, in the readout's columns. */
function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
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
	render(h(App, props), container);
	return () => render(null, container);
}
