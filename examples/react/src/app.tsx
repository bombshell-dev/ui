import { useMemo, useReducer, type Dispatch } from 'react';
import { createRoot, type Container } from 'react-dom/client';
import type { Element } from '@clack/ui';
import { AccentPicker } from './components/accent-picker.tsx';
import { EventPane } from './components/event-pane.tsx';
import { FilterTabs } from './components/filter-tabs.tsx';
import { Hints } from './components/hints.tsx';
import { NewTask } from './components/new-task.tsx';
import { Tasks } from './components/tasks.tsx';
import { MissingWindowError, WindowContext } from './hooks.ts';
import {
	initialState,
	reduce,
	remaining,
	type Task,
	type TaskAction,
	type TaskState,
} from './model.ts';

export type { Filter, Task } from './model.ts';

export interface AppProps {
	tasks?: readonly Task[];
}

/** The task list's state and the dispatch that changes it, as the components take them. */
export interface TaskList {
	readonly state: TaskState;
	readonly dispatch: Dispatch<TaskAction>;
}

/**
 * A small task list, beside a sidebar with a live log of the terminal's pointer and key events and, below it, the
 * focused control's shortcuts.
 */
export function App({ tasks = [] }: AppProps) {
	const [state, dispatch] = useReducer(reduce, tasks, initialState);
	const list = useMemo(() => ({ state, dispatch }), [state]);
	return (
		<div className="demo">
			<div className="app">
				<Title list={list} />
				<NewTask list={list} />
				<FilterTabs list={list} />
				<Tasks list={list} />
				<AccentPicker />
			</div>
			<div className="sidebar">
				<EventPane />
				<Hints />
			</div>
		</div>
	);
}

function Title({ list }: { list: TaskList }) {
	return (
		<div className="title">
			<span className="name">tasks</span>
			<span className="subtle">{`· ${remaining(list.state)} left`}</span>
		</div>
	);
}

/* oxlint-disable bombshell-dev/exported-function-async -- React renders on its own schedule; this returns at once. */
/**
 * Render the app into `root`; returns a function that unmounts it. React reads the DOM globals as it loads, so
 * import this module once `ui.applyShims(globalThis)` points them at the UI.
 */
export function mount(root: Element, props: AppProps = {}): () => void {
	const window = root.ownerDocument.defaultView;
	if (!window) {
		throw new MissingWindowError({ where: 'mount' });
	}
	// React's container type is lib.dom's; @clack/ui implements the members it calls.
	const reactRoot = createRoot(root as unknown as Container);
	reactRoot.render(
		<WindowContext.Provider value={window}>
			<App {...props} />
		</WindowContext.Provider>,
	);
	return () => reactRoot.unmount();
}
