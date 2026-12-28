import { render, type ContainerNode } from 'preact';
import { useMemo } from 'preact/hooks';
import type { Element } from '@clack/ui';
import { AccentPicker } from './components/accent-picker.tsx';
import { EventPane } from './components/event-pane.tsx';
import { FilterTabs } from './components/filter-tabs.tsx';
import { Hints } from './components/hints.tsx';
import { NewTask } from './components/new-task.tsx';
import { Tasks } from './components/tasks.tsx';
import { MissingWindowError, WindowContext } from './hooks.ts';
import { createTaskList, type Task, type TaskList } from './model.ts';

export type { Filter, Task } from './model.ts';

export interface AppProps {
	tasks?: readonly Task[];
}

/**
 * A small task list, beside a sidebar with a live log of the terminal's pointer and key events and, below it, the
 * focused control's shortcuts.
 */
export function App({ tasks = [] }: AppProps) {
	const list = useMemo(() => createTaskList(tasks), []);
	return (
		<div class="demo">
			<div class="app">
				<Title list={list} />
				<NewTask list={list} />
				<FilterTabs list={list} />
				<Tasks list={list} />
				<AccentPicker />
			</div>
			<div class="sidebar">
				<EventPane />
				<Hints />
			</div>
		</div>
	);
}

function Title({ list }: { list: TaskList }) {
	return (
		<div class="title">
			<span class="name">tasks</span>
			<span class="subtle">{`· ${list.remaining.value} left`}</span>
		</div>
	);
}

/* oxlint-disable bombshell-dev/exported-function-async -- Preact renders synchronously. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	const window = root.ownerDocument.defaultView;
	if (!window) {
		throw new MissingWindowError({ where: 'mount' });
	}
	// Preact's container type is lib.dom's; @clack/ui implements the members it calls.
	const container = root as unknown as ContainerNode;
	render(
		<WindowContext.Provider value={window}>
			<App {...props} />
		</WindowContext.Provider>,
		container,
	);
	return () => render(null, container);
}
