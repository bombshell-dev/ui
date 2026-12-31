import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';

export type Filter = 'all' | 'active' | 'done';

export const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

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

/** The task list's state, as signals, and the actions that change it. */
export interface TaskList {
	readonly tasks: ReadonlySignal<readonly Task[]>;
	/** The text typed into the new task field. */
	readonly draft: ReadonlySignal<string>;
	readonly filter: ReadonlySignal<Filter>;
	/** The task added last, until a task is toggled or the filter changes: the one app.css highlights as it appears. */
	readonly added: ReadonlySignal<number | null>;
	/** How many tasks are still to do. */
	readonly remaining: ReadonlySignal<number>;
	/** The tasks the filter shows, newest first, with finished ones sinking to the bottom. */
	readonly visible: ReadonlySignal<readonly Task[]>;
	type(text: string): void;
	/** Adds the draft as a task, unless it's blank, and clears it. */
	add(): void;
	toggle(id: number): void;
	select(filter: Filter): void;
}

export function createTaskList(initial: readonly Task[] = []): TaskList {
	const tasks: Signal<readonly Task[]> = signal(initial);
	const draft = signal('');
	const filter = signal<Filter>('all');
	const added = signal<number | null>(null);

	/** Checks off every unfinished task that completes on `event`. */
	const complete = (event: Task['completesOn']): void => {
		if (tasks.value.some((task) => !task.done && task.completesOn === event)) {
			tasks.value = tasks.value.map((task) =>
				!task.done && task.completesOn === event ? { ...task, done: true } : task,
			);
		}
	};

	return {
		tasks,
		draft,
		filter,
		added,
		remaining: computed(() => tasks.value.filter((task) => !task.done).length),
		visible: computed(() =>
			tasks.value
				.filter((task) =>
					filter.value === 'all' ? true : filter.value === 'done' ? task.done : !task.done,
				)
				.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id),
		),
		type(text) {
			batch(() => {
				draft.value = text;
				complete('input');
			});
		},
		add() {
			const text = draft.value.trim();
			if (text === '') {
				return;
			}
			const id = Math.max(0, ...tasks.value.map((task) => task.id)) + 1;
			batch(() => {
				tasks.value = [...tasks.value, { id, text, done: false }];
				draft.value = '';
				added.value = id;
			});
		},
		toggle(id) {
			batch(() => {
				tasks.value = tasks.value.map((task) =>
					task.id === id ? { ...task, done: !task.done } : task,
				);
				added.value = null;
			});
		},
		select(next) {
			if (next !== filter.value) {
				batch(() => {
					filter.value = next;
					complete('tabs');
					// The new task's highlight has played: coming back to its tab shouldn't play it again.
					added.value = null;
				});
			}
		},
	};
}
