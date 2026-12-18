import { h, render, type ContainerNode } from 'preact';
import { useState } from 'preact/hooks';
import type { Element } from '@clack/ui';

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
		{ class: 'app', style: { flexDirection: 'column', color: 'white' } },
		h('span', { style: { color: 'cyan' } }, `tasks · ${remaining} left`),
		h(
			'div',
			{ style: { gap: '1px' } },
			h('span', { style: { color: 'gray' } }, 'new'),
			h('input', {
				name: 'draft',
				value: draft,
				onInput: (event: Event) => setDraft((event.currentTarget as HTMLInputElement).value),
				onKeyDown: (event: KeyboardEvent) => {
					if (event.key === 'Enter') {
						add();
					}
				},
			}),
			// Form controls are not painted yet, so the draft is mirrored as text.
			h('span', null, draft === '' ? '…' : draft),
		),
		h(
			'select',
			{
				name: 'filter',
				value: filter,
				onChange: (event: Event) =>
					setFilter((event.currentTarget as HTMLSelectElement).value as Filter),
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
						{ key: task.id, class: task.done ? 'task done' : 'task', style: { gap: '1px' } },
						h('input', {
							type: 'checkbox',
							name: `task-${task.id}`,
							checked: task.done,
							onChange: () => toggle(task.id),
						}),
						h(
							'span',
							{ style: { color: task.done ? 'gray' : 'white' } },
							task.done ? '[x]' : '[ ]',
						),
						h('span', { style: { color: task.done ? 'gray' : 'white' } }, task.text),
					),
				),
		h('textarea', {
			name: 'notes',
			value: notes,
			onInput: (event: Event) => setNotes((event.currentTarget as HTMLTextAreaElement).value),
		}),
		h('span', { style: { color: 'gray' } }, `notes · ${notes.length} chars`),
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
