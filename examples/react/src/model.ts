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

/** The task list's state. */
export interface TaskState {
	readonly tasks: readonly Task[];
	/** The text typed into the new task field. */
	readonly draft: string;
	readonly filter: Filter;
	/** The task added last, until a task is toggled or the filter changes: the one app.css highlights as it appears. */
	readonly added: number | null;
}

/** What changes the task list. */
export type TaskAction =
	| { type: 'type'; text: string }
	/** Adds the draft as a task, unless it's blank, and clears it. */
	| { type: 'add' }
	| { type: 'toggle'; id: number }
	| { type: 'select'; filter: Filter };

/** The list as it starts: `tasks`, an empty draft, and every task shown. */
export function initialState(tasks: readonly Task[] = []): TaskState {
	return { tasks, draft: '', filter: 'all', added: null };
}

/** Checks off every unfinished task that completes on `event`. */
function complete(tasks: readonly Task[], event: Task['completesOn']): readonly Task[] {
	return tasks.some((task) => !task.done && task.completesOn === event)
		? tasks.map((task) =>
				!task.done && task.completesOn === event ? { ...task, done: true } : task,
			)
		: tasks;
}

/** The list after `action`, for `useReducer`. */
export function reduce(state: TaskState, action: TaskAction): TaskState {
	switch (action.type) {
		case 'type':
			return { ...state, draft: action.text, tasks: complete(state.tasks, 'input') };
		case 'add': {
			const text = state.draft.trim();
			if (text === '') {
				return state;
			}
			const id = Math.max(0, ...state.tasks.map((task) => task.id)) + 1;
			return { ...state, tasks: [...state.tasks, { id, text, done: false }], draft: '', added: id };
		}
		case 'toggle':
			return {
				...state,
				tasks: state.tasks.map((task) =>
					task.id === action.id ? { ...task, done: !task.done } : task,
				),
				added: null,
			};
		case 'select':
			if (action.filter === state.filter) {
				return state;
			}
			return {
				...state,
				filter: action.filter,
				tasks: complete(state.tasks, 'tabs'),
				// The new task's highlight has played: coming back to its tab shouldn't play it again.
				added: null,
			};
	}
}

/** How many tasks are still to do. */
export function remaining({ tasks }: TaskState): number {
	return tasks.filter((task) => !task.done).length;
}

/** The tasks the filter shows, newest first, with finished ones sinking to the bottom. */
export function visible({ tasks, filter }: TaskState): readonly Task[] {
	return tasks
		.filter((task) => (filter === 'all' ? true : filter === 'done' ? task.done : !task.done))
		.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);
}
