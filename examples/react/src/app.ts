import { createElement as h, useState, type ReactElement } from 'react';
import { createRoot, type Container } from 'react-dom/client';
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

/** The Preact example's task list, written against React's controlled inputs. */
export function App({
	tasks: initialTasks = [],
	notes: initialNotes = '',
}: AppProps): ReactElement {
	const [tasks, setTasks] = useState(initialTasks);
	const [draft, setDraft] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [notes, setNotes] = useState(initialNotes);
	const [hovered, setHovered] = useState<number | null>(null);
	const [pointer, setPointer] = useState('move the mouse');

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

	function toggle(id: number) {
		setTasks(tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
	}

	return h(
		'div',
		{
			className: 'app',
			style: { flexDirection: 'column', color: 'white' },
			onPointerMove: (event) => setPointer(`pointer ${event.clientX},${event.clientY}`),
			onPointerDown: (event) =>
				setPointer(`button ${event.button} down ${event.clientX},${event.clientY}`),
		},
		h('span', { style: { color: 'cyan' } }, `tasks · ${remaining} left`),
		h(
			'div',
			{ style: { gap: '1px' } },
			h('span', { style: { color: 'gray' } }, 'new'),
			h('input', {
				name: 'draft',
				value: draft,
				// React's onChange fires on every input event.
				onChange: (event) => setDraft(valueOf(event.currentTarget)),
				onKeyDown: (event) => {
					if (event.key === 'Enter') {
						add();
					}
				},
			}),
			h('span', null, draft === '' ? '…' : draft),
			h('button', { onClick: add, style: { color: 'cyan' } }, '[add]'),
		),
		h(
			'select',
			{
				name: 'filter',
				value: filter,
				onChange: (event) => setFilter(valueOf(event.currentTarget) as Filter),
			},
			h('option', { value: 'all' }, 'all'),
			h('option', { value: 'active' }, 'active'),
			h('option', { value: 'done' }, 'done'),
		),
		h('span', { style: { color: 'gray' } }, `showing ${filter}`),
		visible.length === 0
			? h('span', { style: { color: 'gray' } }, 'nothing here')
			: visible.map((task) =>
					h(
						'div',
						{
							key: task.id,
							className: task.done ? 'task done' : 'task',
							style: { gap: '1px', cursor: 'pointer' },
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
						h('span', { style: { color: rowColor(task, hovered) } }, task.done ? '[x]' : '[ ]'),
						h('span', { style: { color: rowColor(task, hovered) } }, task.text),
					),
				),
		h('textarea', {
			name: 'notes',
			value: notes,
			onChange: (event) => setNotes(valueOf(event.currentTarget)),
		}),
		h('span', { style: { color: 'gray' } }, `notes · ${notes.length} chars`),
		h('span', { style: { color: 'magenta' } }, pointer),
	);
}

/** @types/react types controls with lib.dom, which this package does not load. */
function valueOf(control: unknown): string {
	return (control as { value: string }).value;
}

function rowColor(task: Task, hovered: number | null): ColorValue {
	return hovered === task.id ? 'yellow' : task.done ? 'gray' : 'white';
}

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// React's container type is lib.dom's; @clack/ui implements the members it calls.
	const reactRoot = createRoot(root as unknown as Container);
	reactRoot.render(h(App, props));
	return () => reactRoot.unmount();
}
