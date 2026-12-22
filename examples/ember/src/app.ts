/* oxlint-disable bombshell-dev/exported-function-async -- mounting and unmounting are synchronous. */
import { renderComponent } from 'ember-source/@ember/renderer/index.js';
import { template } from 'ember-source/@ember/template-compiler/runtime.js';
import { on } from 'ember-source/@ember/modifier/index.js';
import { trackedObject } from 'ember-source/@ember/reactive/collections.js';
import type { Element, KeyboardEvent, MouseEvent, PointerEvent, WheelEvent } from '@clack/ui';
import {
	BRIGHT,
	FILTERS,
	ICON_ADD,
	KEYLINE,
	LABEL_WIDTH,
	LOG_LIFETIME,
	LOG_LIMIT,
	READOUT_FILL,
	SUBTLE,
	SUBTLE_RULE,
	adjacentFilter,
	complete,
	coords,
	css,
	faded,
	labelStyle,
	padded,
	rowColor,
	rule,
	tabStyle,
	type Filter,
	type LogEntry,
	type Task,
} from './demo.ts';

export type { Filter, Task } from './demo.ts';

export interface AppProps {
	tasks?: Task[];
}

interface State {
	tasks: Task[];
	draft: string;
	filter: Filter;
	hoveredField: string | null;
	focusedField: string | null;
	pointer: readonly [x: number, y: number] | null;
	log: readonly LogEntry[];
	now: number;
}

/**
 * The Preact example's task list as a strict-mode Ember component. Its template compiles at
 * runtime, and its state is one tracked object that both the template and `mount` read.
 */
function createApp(state: State, root: Element): object {
	/** The control a label focuses, found in the rendered tree. */
	const focusControl = (selector: string): void =>
		(root.querySelector(selector) as unknown as { focus(): void } | null)?.focus();

	const add = (): void => {
		const text = state.draft.trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...state.tasks.map((task) => task.id)) + 1;
		state.tasks = [...state.tasks, { id, text, done: false }];
		state.draft = '';
	};
	const toggle = (id: number): void => {
		state.tasks = state.tasks.map((task) =>
			task.id === id ? { ...task, done: !task.done } : task,
		);
	};
	const selectFilter = (next: Filter): void => {
		if (next !== state.filter) {
			state.filter = next;
			state.tasks = complete(state.tasks, 'tabs');
		}
	};

	const scope = {
		on,
		state,
		FILTERS,
		ICON_ADD,
		// Helpers: plain functions the template calls with tracked arguments.
		remaining: (tasks: Task[]) => tasks.filter((task) => !task.done).length,
		// Newest first, with finished tasks sinking to the bottom.
		visible: (tasks: Task[], filter: Filter) =>
			tasks
				.filter((task) => (filter === 'all' ? true : filter === 'done' ? task.done : !task.done))
				.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id),
		isEmpty: (list: readonly unknown[]) => list.length === 0,
		label: (text: string) => text.padEnd(LABEL_WIDTH),
		appStyle: css({
			gap: '3px',
			color: 'white',
			paddingTop: '1px',
			paddingBottom: '1px',
			paddingLeft: '2px',
			paddingRight: '2px',
		}),
		columnStyle: css({ flexDirection: 'column', gap: '1px' }),
		tasksStyle: css({ flexDirection: 'column', paddingLeft: KEYLINE }),
		subtleStyle: css({ color: SUBTLE }),
		readoutStyle: css({ display: 'flex', backgroundColor: READOUT_FILL }),
		/** A label follows its controls, and is a flex box so it is a pointer target of its own. */
		labelCss: (hovered: boolean, focused: boolean) =>
			css({ display: 'flex', ...labelStyle(hovered, focused) }),
		is: (a: unknown, b: unknown) => a === b,
		isTab: (name: string | null) => name?.startsWith('tab-') ?? false,
		tabName: (option: string) => `tab-${option}`,
		taskName: (task: Task) => `task-${task.id}`,
		/**
		 * A field's rule: the accent while focused, solid white while hovered or holding a value, and
		 * subtle gray while it shows its placeholder.
		 */
		fieldRule: (focused: boolean, hovered: boolean, value: string) =>
			css(rule(focused ? 'accentcolor' : hovered || value !== '' ? BRIGHT : SUBTLE_RULE)),
		tabCss: (selected: boolean, hovered: boolean) => css(tabStyle(selected, hovered)),
		// Only the selected tab is in the tab order; arrow keys move between them.
		tabIndex: (option: Filter, filter: Filter) => (option === filter ? '0' : '-1'),
		pressed: (option: Filter, filter: Filter) => String(option === filter),
		rowCss: (task: Task) => css({ color: rowColor(task) }),
		textCss: (task: Task, hovered: string | null) =>
			css({
				color: rowColor(task),
				textDecoration: task.done ? 'line-through' : '',
				fontWeight: hovered === `task-${task.id}` ? 'bold' : 'normal',
			}),
		padded,
		x: (pointer: State['pointer']) => pointer?.[0],
		y: (pointer: State['pointer']) => pointer?.[1],
		entryCss: (entry: LogEntry, now: number) => css({ color: faded(now - entry.at) }),
		// Handlers: helpers that return the listener `{{on}}` adds.
		enter: (name: string) => () => void (state.hoveredField = name),
		leave: (name: string) => () => {
			if (state.hoveredField === name) state.hoveredField = null;
		},
		enterFilterLabel: () => (state.hoveredField = `tab-${state.filter}`),
		leaveFilterLabel: () => {
			if (state.hoveredField === `tab-${state.filter}`) state.hoveredField = null;
		},
		focus: (name: string) => () => void (state.focusedField = name),
		blur: (name: string) => () => {
			if (state.focusedField === name) state.focusedField = null;
		},
		focusDraft: () => focusControl('input[name=draft]'),
		focusTab: () => focusControl('button[aria-pressed=true]'),
		draftInput: (event: Event) => {
			state.draft = (event.currentTarget as unknown as { value: string }).value;
			state.tasks = complete(state.tasks, 'input');
		},
		draftKey: (event: KeyboardEvent) => {
			if (event.key === 'Enter') {
				add();
			}
		},
		add,
		select: (option: Filter) => () => selectFilter(option),
		tabKey: (option: Filter) => (event: KeyboardEvent) => {
			const next = adjacentFilter(option, event.key);
			if (next) {
				event.preventDefault();
				selectFilter(next);
				focusControl(`button[value=${next}]`);
			}
		},
		// Clicking a checkbox does not toggle it yet, so the whole row does.
		toggleTask: (id: number) => () => toggle(id),
	};

	return template(
		`<div style={{appStyle}}>
			<div class="app" style={{columnStyle}}>
				<div style="gap: 1px">
					<span style="color: cyan">tasks</span>
					<span style={{subtleStyle}}>· {{remaining state.tasks}} left</span>
				</div>
				<div style="gap: 1px">
					<span
						class="label"
						style={{labelCss (is state.hoveredField "draft") (is state.focusedField "draft")}}
						{{on "pointerenter" (enter "draft")}}
						{{on "pointerleave" (leave "draft")}}
						{{on "click" focusDraft}}
					>{{label "new"}}</span>
					<input
						name="draft"
						placeholder="what needs doing?"
						value={{state.draft}}
						style={{fieldRule (is state.focusedField "draft") (is state.hoveredField "draft") state.draft}}
						{{on "pointerenter" (enter "draft")}}
						{{on "pointerleave" (leave "draft")}}
						{{on "focus" (focus "draft")}}
						{{on "blur" (blur "draft")}}
						{{on "input" draftInput}}
						{{on "keydown" draftKey}}
					/>
					<button name="add" {{on "click" add}}>{{ICON_ADD}} add</button>
				</div>
				<div style="gap: 1px">
					<span
						class="label"
						style={{labelCss (isTab state.hoveredField) (isTab state.focusedField)}}
						{{on "pointerenter" enterFilterLabel}}
						{{on "pointerleave" leaveFilterLabel}}
						{{on "click" focusTab}}
					>{{label "show"}}</span>
					<div>
						{{#each FILTERS key="@identity" as |option|}}
							<button
								tabindex={{tabIndex option state.filter}}
								name="filter"
								value={{option}}
								aria-pressed={{pressed option state.filter}}
								style={{tabCss (is option state.filter) (is state.hoveredField (tabName option))}}
								{{on "pointerenter" (enter (tabName option))}}
								{{on "pointerleave" (leave (tabName option))}}
								{{on "focus" (focus (tabName option))}}
								{{on "blur" (blur (tabName option))}}
								{{on "click" (select option)}}
								{{on "keydown" (tabKey option)}}
							>{{option}}</button>
						{{/each}}
					</div>
				</div>
				<div class="tasks" style={{tasksStyle}}>
					{{#each (visible state.tasks state.filter) key="id" as |task|}}
						<div
							class={{if task.done "task done" "task"}}
							style="gap: 1px; cursor: pointer"
							{{on "pointerenter" (enter (taskName task))}}
							{{on "pointerleave" (leave (taskName task))}}
							{{on "click" (toggleTask task.id)}}
						>
							<input
								type="checkbox"
								style={{rowCss task}}
								name={{taskName task}}
								checked={{task.done}}
								{{on "change" (toggleTask task.id)}}
							/>
							<span style={{textCss task state.hoveredField}}>{{task.text}}</span>
						</div>
					{{else}}
						<span style={{subtleStyle}}>nothing here</span>
					{{/each}}
				</div>
			</div>
			<div class="events" style="flex-direction: column">
				<div class="pointer" style="gap: 1px">
					<span style={{subtleStyle}}>pointer</span>
					<span style={{readoutStyle}}>{{padded (x state.pointer)}}</span>
					<span style={{readoutStyle}}>{{padded (y state.pointer)}}</span>
				</div>
				{{#each state.log key="id" as |entry|}}
					<span style={{entryCss entry state.now}}>{{entry.text}}</span>
				{{/each}}
			</div>
		</div>`,
		{ scope: () => scope },
	);
}

/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	const state = trackedObject<State>({
		tasks: props.tasks ?? [],
		draft: '',
		filter: 'all',
		hoveredField: null,
		focusedField: null,
		pointer: null,
		log: [],
		now: performance.now(),
	});
	const document = root.ownerDocument;
	const window = document.defaultView!;

	// While any entry is still fading, step the fade on each animation frame and drop the entries
	// that have faded out.
	let frame: number | undefined;
	const step = (timestamp: number): void => {
		state.now = timestamp;
		state.log = state.log.filter((entry) => timestamp - entry.at < LOG_LIFETIME);
		frame = state.log.length > 0 ? window.requestAnimationFrame(step) : undefined;
	};

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	let nextEntry = 0;
	const record = (text: string, x?: number, y?: number): void => {
		if (x !== undefined && y !== undefined) {
			state.pointer = [x, y];
		}
		const at = performance.now();
		state.now = at;
		state.log = [{ id: nextEntry++, text, at }, ...state.log].slice(0, LOG_LIMIT);
		frame ??= window.requestAnimationFrame(step);
	};
	const listeners: [string, (event: Event) => void][] = [
		[
			'pointermove',
			(event) => {
				const { clientX, clientY } = event as PointerEvent;
				state.pointer = [clientX, clientY];
			},
		],
		[
			'pointerdown',
			(event) => {
				const { button, clientX, clientY } = event as PointerEvent;
				record(`down ${button} ${coords(clientX, clientY)}`, clientX, clientY);
			},
		],
		[
			'pointerup',
			(event) => {
				const { button, clientX, clientY } = event as PointerEvent;
				record(`up   ${button} ${coords(clientX, clientY)}`, clientX, clientY);
			},
		],
		[
			'click',
			(event) => {
				const { clientX, clientY } = event as MouseEvent;
				record(`click  ${coords(clientX, clientY)}`, clientX, clientY);
			},
		],
		[
			'wheel',
			(event) => {
				const { deltaY, clientX, clientY } = event as WheelEvent;
				record(`wheel${deltaY < 0 ? '↑' : '↓'} ${coords(clientX, clientY)}`, clientX, clientY);
			},
		],
		['keydown', (event) => record(`key  ${(event as KeyboardEvent).key}`)],
	];
	for (const [type, listener] of listeners) {
		document.addEventListener(type, listener);
	}

	// renderComponent's `into` is lib.dom's Element; @clack/ui implements the members Glimmer calls.
	const result = renderComponent(createApp(state, root), {
		into: root as unknown as Parameters<typeof renderComponent>[1]['into'],
	});
	return () => {
		for (const [type, listener] of listeners) {
			document.removeEventListener(type, listener);
		}
		if (frame !== undefined) {
			window.cancelAnimationFrame(frame);
		}
		result.destroy();
	};
}
