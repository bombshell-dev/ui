import { createSignal, For, Show, type JSX } from 'solid-js';
import { delegateEvents, DelegatedEvents, render } from 'solid-js/web';
import html from 'solid-js/html';
import type {
	ColorValue,
	Element,
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
	KeyboardEvent,
	PointerEvent,
} from '@clack/ui';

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

/** The Preact example's task list, written with Solid signals and tagged templates (no JSX build). */
export function App(props: AppProps): JSX.Element {
	const [tasks, setTasks] = createSignal(props.tasks ?? []);
	const [draft, setDraft] = createSignal('');
	const [filter, setFilter] = createSignal<Filter>('all');
	const [notes, setNotes] = createSignal(props.notes ?? '');
	const [hovered, setHovered] = createSignal<number | null>(null);
	const [pointer, setPointer] = createSignal('move the mouse');

	const remaining = (): number => tasks().filter((task) => !task.done).length;
	const visible = (): Task[] =>
		tasks().filter((task) =>
			filter() === 'all' ? true : filter() === 'done' ? task.done : !task.done,
		);

	function add() {
		const text = draft().trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks().map((task) => task.id)) + 1;
		setTasks([...tasks(), { id, text, done: false }]);
		setDraft('');
	}

	function toggle(id: number) {
		setTasks(tasks().map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
	}

	function rowColor(task: Task): ColorValue {
		return hovered() === task.id ? 'yellow' : task.done ? 'gray' : 'white';
	}

	return html`
		<div
			class="app"
			style=${{ 'flex-direction': 'column', color: 'white' }}
			onPointerMove=${(event: PointerEvent) => setPointer(`pointer ${event.clientX},${event.clientY}`)}
			onPointerDown=${(event: PointerEvent) =>
				setPointer(`button ${event.button} down ${event.clientX},${event.clientY}`)}
		>
			<span style=${{ color: 'cyan' }}>${() => `tasks · ${remaining()} left`}</span>
			<div style=${{ gap: '1px' }}>
				<span style=${{ color: 'gray' }}>new</span>
				<input
					name="draft"
					value=${draft}
					onInput=${(event: Event) => setDraft((event.currentTarget as HTMLInputElement).value)}
					onKeyDown=${(event: KeyboardEvent) => {
						if (event.key === 'Enter') {
							add();
						}
					}}
				/>
				<span>${() => (draft() === '' ? '…' : draft())}</span>
				<button onClick=${add} style=${{ color: 'cyan' }}>[add]</button>
			</div>
			<select
				name="filter"
				value=${filter}
				onChange=${(event: Event) =>
					setFilter((event.currentTarget as HTMLSelectElement).value as Filter)}
			>
				<option value="all">all</option>
				<option value="active">active</option>
				<option value="done">done</option>
			</select>
			<span style=${{ color: 'gray' }}>${() => `showing ${filter()}`}</span>
			<${Show}
				when=${() => visible().length > 0}
				fallback=${html`<span style=${{ color: 'gray' }}>nothing here</span>`}
			>
				<${For} each=${visible}>
					${(task: Task) => html`
						<div
							class=${task.done ? 'task done' : 'task'}
							style=${{ gap: '1px', cursor: 'pointer' }}
							onClick=${() => toggle(task.id)}
							onPointerEnter=${() => setHovered(task.id)}
							onPointerLeave=${() => setHovered((id) => (id === task.id ? null : id))}
						>
							<input
								type="checkbox"
								name=${`task-${task.id}`}
								checked=${task.done}
								onChange=${() => toggle(task.id)}
							/>
							<span style=${() => ({ color: rowColor(task) })}>${task.done ? '[x]' : '[ ]'}</span>
							<span style=${() => ({ color: rowColor(task) })}>${task.text}</span>
						</div>
					`}
				<//>
			<//>
			<textarea
				name="notes"
				value=${notes}
				onInput=${(event: Event) => setNotes((event.currentTarget as HTMLTextAreaElement).value)}
			></textarea>
			<span style=${{ color: 'gray' }}>${() => `notes · ${notes().length} chars`}</span>
			<span style=${{ color: 'magenta' }}>${pointer}</span>
		</div>
	`;
}

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// SPIKE: solid-js/web reads the global `document` whenever it builds a node (templates, text,
	// `insert`), and delegates `click`/`input`/`keydown`/`pointer*` listeners to `window.document`.
	// Nothing reaches the root's document otherwise, so point both globals at it while mounted.
	const document = root.ownerDocument;
	Object.assign(globalThis, { window: { document }, document });
	// Solid delegates once per template, to whichever document was global the first time that
	// template ran, so a second UI (a second test) never hears its events without this.
	delegateEvents([...DelegatedEvents], document as unknown as Parameters<typeof delegateEvents>[1]);
	// Solid's container type is lib.dom's; @clack/ui implements the members it calls.
	return render(() => App(props), root as unknown as Parameters<typeof render>[1]);
}
