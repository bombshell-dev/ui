import './browser-globals.ts';
import {
	createApp,
	defineComponent,
	h,
	ref,
	vModelText,
	withDirectives,
	type PropType,
} from 'vue';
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

/** The Preact example's task list, written with Vue render functions and `v-model` directives. */
export const App = defineComponent({
	props: {
		tasks: { type: Array as PropType<Task[]>, default: () => [] },
		notes: { type: String, default: '' },
	},
	setup(props) {
		const tasks = ref<Task[]>(props.tasks);
		const draft = ref('');
		const filter = ref<Filter>('all');
		const notes = ref(props.notes);
		const hovered = ref<number | null>(null);
		const pointer = ref('move the mouse');

		function add() {
			const text = draft.value.trim();
			if (text === '') {
				return;
			}
			const id = Math.max(0, ...tasks.value.map((task) => task.id)) + 1;
			tasks.value = [...tasks.value, { id, text, done: false }];
			draft.value = '';
		}

		function toggle(id: number) {
			tasks.value = tasks.value.map((task) =>
				task.id === id ? { ...task, done: !task.done } : task,
			);
		}

		function rowColor(task: Task): ColorValue {
			return hovered.value === task.id ? 'yellow' : task.done ? 'gray' : 'white';
		}

		return () => {
			const remaining = tasks.value.filter((task) => !task.done).length;
			const visible = tasks.value.filter((task) =>
				filter.value === 'all' ? true : filter.value === 'done' ? task.done : !task.done,
			);

			return h(
				'div',
				{
					class: 'app',
					style: { flexDirection: 'column', color: 'white' },
					onPointermove: (event: PointerEvent) =>
						(pointer.value = `pointer ${event.clientX},${event.clientY}`),
					onPointerdown: (event: PointerEvent) =>
						(pointer.value = `button ${event.button} down ${event.clientX},${event.clientY}`),
				},
				[
					h('span', { style: { color: 'cyan' } }, `tasks · ${remaining} left`),
					h('div', { style: { gap: '1px' } }, [
						h('span', { style: { color: 'gray' } }, 'new'),
						// `v-model` compiles to these directives; templates need the compiler.
						withDirectives(
							h('input', {
								name: 'draft',
								'onUpdate:modelValue': (value: string) => (draft.value = value),
								onKeydown: (event: KeyboardEvent) => {
									if (event.key === 'Enter') {
										add();
									}
								},
							}),
							[[vModelText, draft.value]],
						),
						h('span', null, draft.value === '' ? '…' : draft.value),
						h('button', { onClick: add, style: { color: 'cyan' } }, '[add]'),
					]),
					// `vModelSelect` walks `select.options`, which @clack/ui lacks, and its mounted hook
					// throws before the first paint, so the select listens for `change` by hand.
					h(
						'select',
						{
							name: 'filter',
							onChange: (event: Event) =>
								(filter.value = (event.currentTarget as HTMLSelectElement).value as Filter),
						},
						[
							h('option', { value: 'all' }, 'all'),
							h('option', { value: 'active' }, 'active'),
							h('option', { value: 'done' }, 'done'),
						],
					),
					h('span', { style: { color: 'gray' } }, `showing ${filter.value}`),
					visible.length === 0
						? h('span', { style: { color: 'gray' } }, 'nothing here')
						: visible.map((task) =>
								h(
									'div',
									{
										key: task.id,
										class: task.done ? 'task done' : 'task',
										style: { gap: '1px', cursor: 'pointer' },
										onClick: () => toggle(task.id),
										onPointerenter: () => (hovered.value = task.id),
										onPointerleave: () => {
											if (hovered.value === task.id) {
												hovered.value = null;
											}
										},
									},
									[
										h('input', {
											type: 'checkbox',
											name: `task-${task.id}`,
											checked: task.done,
											onChange: () => toggle(task.id),
										}),
										h('span', { style: { color: rowColor(task) } }, task.done ? '[x]' : '[ ]'),
										h('span', { style: { color: rowColor(task) } }, task.text),
									],
								),
							),
					withDirectives(
						h('textarea', {
							name: 'notes',
							'onUpdate:modelValue': (value: string) => (notes.value = value),
						}),
						[[vModelText, notes.value]],
					),
					h('span', { style: { color: 'gray' } }, `notes · ${notes.value.length} chars`),
					h('span', { style: { color: 'magenta' } }, pointer.value),
				],
			);
		};
	},
});

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	const app = createApp(App, { ...props });
	// Vue's container type is lib.dom's; @clack/ui implements the members it calls.
	app.mount(root as unknown as Parameters<typeof app.mount>[0]);
	return () => app.unmount();
}
