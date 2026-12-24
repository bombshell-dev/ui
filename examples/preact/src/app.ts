import { readFileSync } from 'node:fs';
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

const styles = readFileSync(new URL('./app.css', import.meta.url), 'utf8');

/** A small task list that leans on Preact's controlled inputs, keyed lists, and conditionals. */
export function App({ tasks: initialTasks = [] }: AppProps) {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [pointer, setPointer] = useState<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = useState<readonly LogEntry[]>([]);
	const app = useRef<Element>(null);
	const nextEntry = useRef(0);
	const [finished, setFinished] = useState<Task | null>(null);
	const [undoable, setUndoable] = useState(false);
	const shown = useRef(tasks);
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

	// A task that was just checked off, however that happened, can be undone until its notice ends.
	useEffect(() => {
		const before = shown.current;
		shown.current = tasks;
		const task = tasks.find(
			({ id, done }) => done && before.some((old) => old.id === id && !old.done),
		);
		if (task) {
			setFinished(task);
			setUndoable(true);
		}
	}, [tasks]);
	useEffect(() => {
		if (!undoable) {
			return;
		}
		const timer = setTimeout(() => setUndoable(false), NOTICE_LIFETIME);
		return () => clearTimeout(timer);
	}, [finished, undoable]);

	const remaining = tasks.filter((task) => !task.done).length;
	// Newest first, with finished tasks sinking to the bottom.
	const sorted = tasks.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);
	const visible = sorted.filter((task) => matches(task, filter)).map((task) => task.id);

	// What the last render showed, for the side the tasks that changed since come from, and their turns.
	const [view, setView] = useState<View>({
		filter,
		visible,
		from: 0,
		turns: turnsOf(visible),
		gone: 0,
		swap: false,
		open: 0,
	});
	if (view.filter !== filter || String(view.visible) !== String(visible)) {
		const leaving = view.visible.filter((id) => !visible.includes(id));
		const gone = leaving.length === 0 ? 0 : LEAVE_TIME + (leaving.length - 1) * STAGGER;
		const swap = leaving.length > 0 && leaving.length === view.visible.length;
		setView({
			filter,
			visible,
			from: Math.sign(FILTERS.indexOf(filter) - FILTERS.indexOf(view.filter)),
			turns: new Map([
				...turnsOf(visible.filter((id) => !view.visible.includes(id))),
				...turnsOf(leaving),
			]),
			gone,
			swap,
			open: swap ? HANDOFF : gone,
		});
	}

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

	function undo(id: number) {
		setTasks((current) =>
			current.map((task) =>
				task.id === id ? { ...task, done: false, completesOn: undefined } : task,
			),
		);
		setUndoable(false);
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
			h(
				'div',
				{ class: 'summary' },
				h('span', { class: 'left' }, `· ${remaining} left`),
				h(
					'div',
					{ class: 'meter' },
					h('div', {
						style: `width: ${((tasks.length - remaining) / Math.max(1, tasks.length)) * 100}%`,
					}),
				),
			),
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
				{
					style: `--from: ${view.from}; --sweep: ${view.from < 0 ? -1 : 1}; --gone: ${view.gone}ms; --open: ${view.open}ms`,
					class: view.swap ? 'swap' : undefined,
				},
				...tasks.toReversed().map((task) =>
					h(
						'li',
						{
							key: task.id,
							class: task.done ? 'task done' : 'task',
							style: `--turn: ${view.turns.get(task.id) ?? 0}; --delay: calc(var(--turn) * ${STAGGER}ms)`,
							inert: !visible.includes(task.id),
							// Clicking a checkbox does not toggle it yet, so the whole row does.
							onClick: () => toggle(task.id),
						},
						h('input', {
							type: 'checkbox',
							name: `task-${task.id}`,
							checked: task.done,
							onChange: () => toggle(task.id),
						}),
						h(Letters, { text: task.text }),
					),
				),
				visible.length === 0 && h('li', { key: 'empty', class: 'empty' }, 'nothing here'),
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
		finished &&
			h(
				'div',
				{ key: finished.id, class: 'notice', inert: !undoable },
				h(
					'div',
					{},
					h('span', {}, `■ ${finished.text}`),
					h('div', { class: 'meter' }, h('div', {})),
					h('button', { name: 'undo', onClick: () => undo(finished.id) }, 'undo'),
				),
			),
	);
}

interface LogEntry {
	id: number;
	text: string;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/** How long, in milliseconds, an event stays in the log: a little longer than it takes to fade. */
const LOG_LIFETIME = 700;

/** How long, in milliseconds, a finished task can be undone: as long as the notice's meter takes to run out. */
const NOTICE_LIFETIME = 4000;

/** How much later, in milliseconds, each task comes or goes than the one before it. */
const STAGGER = 50;
/** How long, in milliseconds, a task takes to leave: as long as its transition. */
const LEAVE_TIME = 240;
/** How long, in milliseconds, tasks that swap places with others wait for those to break up. */
const HANDOFF = 80;

interface View {
	filter: Filter;
	/** The ids the filter shows, in order. */
	visible: readonly number[];
	/** The side new tasks come in from: 1 for the right, -1 for the left, 0 for neither. */
	from: number;
	/** Each task the last change added or took away, and how many go before it. */
	turns: ReadonlyMap<number, number>;
	/** How long, in milliseconds, until the last task the change took away is gone. */
	gone: number;
	/** Whether every task left, so the new ones can come in where they were. */
	swap: boolean;
	/** How long, in milliseconds, until the rows of new tasks open. */
	open: number;
}

/** Text in a span a letter, each with its place from 0 to 1, for a stylesheet to stagger. */
function Letters({ text }: { text: string }) {
	const letters = Array.from(graphemes.segment(text), ({ segment }) => segment);
	return h(
		'span',
		{},
		...letters.map((letter, i) =>
			h('i', { key: i, style: `--at: ${i / Math.max(1, letters.length - 1)}` }, letter),
		),
	);
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function turnsOf(ids: readonly number[]): Map<number, number> {
	return new Map(ids.map((id, turn) => [id, turn]));
}

function matches(task: Task, filter: Filter): boolean {
	return filter === 'all' || task.done === (filter === 'done');
}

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
