import { h, render, type ComponentChildren, type ContainerNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ColorValue, Element } from '@clack/ui';

export type Filter = 'all' | 'active' | 'done';

export interface Task {
	id: number;
	text: string;
	done: boolean;
}

export interface AppProps {
	tasks?: Task[];
	notes?: string;
}

/** A small task list that leans on Preact's controlled inputs, keyed lists, and conditionals. */
export function App({ tasks: initialTasks = [], notes: initialNotes = '' }: AppProps) {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [notes, setNotes] = useState(initialNotes);
	const [hovered, setHovered] = useState<number | null>(null);
	const [hoveredField, setHoveredField] = useState<string | null>(null);
	const [pointer, setPointer] = useState('move the mouse');
	const app = useRef<Element>(null);

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	useEffect(() => {
		const document = app.current?.ownerDocument;
		if (!document) {
			return;
		}
		const onMove = (event: Event): void => {
			const { clientX, clientY } = event as PointerEvent;
			setPointer(`pointer ${clientX},${clientY}`);
		};
		const onDown = (event: Event): void => {
			const { button, clientX, clientY } = event as PointerEvent;
			setPointer(`button ${button} down ${clientX},${clientY}`);
		};
		document.addEventListener('pointermove', onMove);
		document.addEventListener('pointerdown', onDown);
		return () => {
			document.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerdown', onDown);
		};
	}, []);

	const remaining = tasks.filter((task) => !task.done).length;
	const visible = tasks.filter((task) =>
		filter === 'all' ? true : filter === 'done' ? task.done : !task.done,
	);

	function add() {
		const text = draft.trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
		setTasks([...tasks, { id, text, done: false }]);
		setDraft('');
	}

	/** Underlines a text field while the pointer is over it. */
	function hoverable(name: string): {
		style: Rule | Record<string, never>;
		onPointerEnter: () => void;
		onPointerLeave: () => void;
	} {
		return {
			style: hoveredField === name ? rule(ACCENT) : {},
			onPointerEnter: () => setHoveredField(name),
			onPointerLeave: () => setHoveredField((current) => (current === name ? null : current)),
		};
	}

	function toggle(id: number) {
		setTasks(tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
	}

	return h(
		'div',
		{
			class: 'app',
			ref: app,
			style: { flexDirection: 'column', gap: '1px', color: 'white' },
		},
		h(
			'div',
			{ style: { gap: '1px' } },
			h('span', { style: { color: 'cyan' } }, 'tasks'),
			h('span', { style: { color: 'gray' } }, `· ${remaining} left`),
		),
		field(
			'new',
			h('input', {
				...hoverable('draft'),
				name: 'draft',
				placeholder: 'what needs doing?',
				value: draft,
				onInput: (event: Event) => setDraft((event.currentTarget as HTMLInputElement).value),
				onKeyDown: (event: KeyboardEvent) => {
					if (event.key === 'Enter') {
						add();
					}
				},
			}),
			h('button', { name: 'add', onClick: add }, `${ICON_ADD} add`),
		),
		field(
			'show',
			...FILTERS.map((option) =>
				h(
					'button',
					{
						key: option,
						name: 'filter',
						value: option,
						'aria-pressed': String(option === filter),
						style: tabStyle(option === filter),
						onClick: () => setFilter(option),
					},
					option,
				),
			),
		),
		h(
			'div',
			{ class: 'tasks', style: { flexDirection: 'column', paddingLeft: KEYLINE } },
			visible.length === 0
				? h('span', { style: { color: 'gray' } }, 'nothing here')
				: visible.map((task) =>
						h(
							'div',
							{
								key: task.id,
								class: task.done ? 'task done' : 'task',
								style: { gap: '1px', cursor: 'pointer' },
								// Clicking a checkbox does not toggle it yet, so the whole row does.
								onClick: () => toggle(task.id),
								onPointerEnter: () => setHovered(task.id),
								onPointerLeave: () => setHovered((id) => (id === task.id ? null : id)),
							},
							h('input', {
								type: 'checkbox',
								name: `task-${task.id}`,
								checked: task.done,
								onChange: () => toggle(task.id),
							}),
							h(
								'span',
								{
									style: {
										color: rowColor(task, hovered),
										// The hovered row reads as clickable, like a link; done tasks are struck out.
										textDecoration: decoration(task, hovered),
									},
								},
								task.text,
							),
						),
					),
		),
		field(
			'notes',
			h(
				'div',
				{ style: { flexDirection: 'column' } },
				h('textarea', {
					...hoverable('notes'),
					name: 'notes',
					value: notes,
					onInput: (event: Event) => setNotes((event.currentTarget as HTMLTextAreaElement).value),
				}),
				h('span', { style: { color: 'gray' } }, `${notes.length} chars`),
			),
		),
		h('span', { style: { color: 'gray' } }, pointer),
	);
}

const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

/** Nerd Font `nf-fa-plus`. */
const ICON_ADD = '\uf067';

/** Labels are padded to one width so every control starts on the same column. */
const LABEL_WIDTH = 5;

/** The column controls start on: the label plus the one-cell gap after it. */
const KEYLINE = `${LABEL_WIDTH + 1}px` as const;

/** A row with a gray label in the left gutter and its controls on the keyline. */
function field(label: string, ...controls: ComponentChildren[]): ComponentChildren {
	return h(
		'div',
		{ style: { gap: '1px' } },
		h('span', { style: { color: 'gray' } }, label.padEnd(LABEL_WIDTH)),
		...controls,
	);
}

/** The color of the rule under a selected tab or a hovered field. */
const ACCENT: ColorValue = 'cyan';

/**
 * A thin bottom border, which a terminal draws as an underline across the box's bottom row, so it
 * takes no space. Every other side's width is zeroed, since border widths start at one cell.
 */
interface Rule {
	borderStyle: 'solid';
	borderColor: ColorValue;
	borderTopWidth: '0px';
	borderRightWidth: '0px';
	borderLeftWidth: '0px';
	borderBottomWidth: 'thin';
}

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

/** Tabs sit flat on the canvas; the selected one is underlined with a rule. */
function tabStyle(selected: boolean): { backgroundColor: ColorValue; color: ColorValue } {
	return selected
		? { backgroundColor: 'transparent', color: 'white', ...rule(ACCENT) }
		: { backgroundColor: 'transparent', color: 'gray' };
}

function decoration(task: Task, hovered: number | null): string {
	const lines = [hovered === task.id ? 'underline' : '', task.done ? 'line-through' : ''];
	return lines.filter(Boolean).join(' ');
}

function rowColor(task: Task, hovered: number | null): ColorValue {
	return hovered === task.id ? 'yellow' : task.done ? 'gray' : 'white';
}

/* oxlint-disable bombshell-dev/exported-function-async -- Preact renders synchronously. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// Preact's container type is lib.dom's; @clack/ui implements the members it calls.
	const container = root as unknown as ContainerNode;
	render(h(App, props), container);
	return () => render(null, container);
}
