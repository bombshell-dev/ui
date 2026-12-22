import {
	createApp,
	defineComponent,
	h,
	onMounted,
	onUnmounted,
	ref,
	vModelText,
	watchEffect,
	withDirectives,
	type PropType,
	type VNode,
	type VNodeChild,
} from 'vue';
import type {
	ColorValue,
	Element,
	HTMLButtonElement,
	HTMLInputElement,
	KeyboardEvent,
	MouseEvent,
	PointerEvent,
	WheelEvent,
} from '@clack/ui';

export type Filter = 'all' | 'active' | 'done';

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

export interface AppProps {
	tasks?: Task[];
}

/** The Preact example's task list, written with Vue render functions and `v-model`. */
export const App = defineComponent({
	props: {
		tasks: { type: Array as PropType<Task[]>, default: () => [] },
	},
	setup(props) {
		const tasks = ref<Task[]>(props.tasks);
		const draft = ref('');
		const filter = ref<Filter>('all');
		const hoveredField = ref<string | null>(null);
		const focusedField = ref<string | null>(null);
		const pointer = ref<readonly [x: number, y: number] | null>(null);
		const log = ref<readonly LogEntry[]>([]);
		const now = ref(performance.now());
		const app = ref<Element | null>(null);
		const draftInput = ref<HTMLInputElement | null>(null);
		const tabs: Partial<Record<Filter, HTMLButtonElement | null>> = {};
		let nextEntry = 0;

		// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
		const listeners: [string, (event: Event) => void][] = [];
		onMounted(() => {
			const document = app.value?.ownerDocument;
			if (!document) {
				return;
			}
			const record = (text: string, x?: number, y?: number): void => {
				if (x !== undefined && y !== undefined) {
					pointer.value = [x, y];
				}
				const at = performance.now();
				const id = nextEntry++;
				now.value = at;
				log.value = [{ id, text, at }, ...log.value].slice(0, LOG_LIMIT);
			};
			listeners.push(
				[
					'pointermove',
					(event) => {
						const { clientX, clientY } = event as PointerEvent;
						pointer.value = [clientX, clientY];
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
			);
			for (const [type, listener] of listeners) {
				document.addEventListener(type, listener);
			}
		});
		onUnmounted(() => {
			const document = app.value?.ownerDocument;
			for (const [type, listener] of listeners) {
				document?.removeEventListener(type, listener);
			}
		});

		// While any entry is still fading, step the fade on each animation frame and drop the entries
		// that have faded out.
		watchEffect((onCleanup) => {
			const window = app.value?.ownerDocument.defaultView;
			if (log.value.length === 0 || !window) {
				return;
			}
			let frame = window.requestAnimationFrame(function step(timestamp) {
				now.value = timestamp;
				log.value = log.value.filter((entry) => timestamp - entry.at < LOG_LIFETIME);
				frame = window.requestAnimationFrame(step);
			});
			onCleanup(() => window.cancelAnimationFrame(frame));
		});

		function add() {
			const text = draft.value.trim();
			if (text === '') {
				return;
			}
			const id = Math.max(0, ...tasks.value.map((task) => task.id)) + 1;
			tasks.value = [...tasks.value, { id, text, done: false }];
			draft.value = '';
		}

		/** Tracks the pointer over a field or tab, whose rule brightens while it is hovered. */
		function hoverable(name: string): {
			onPointerenter: () => void;
			onPointerleave: () => void;
		} {
			return {
				onPointerenter: () => (hoveredField.value = name),
				onPointerleave: () => {
					if (hoveredField.value === name) hoveredField.value = null;
				},
			};
		}

		/** Tracks focus on a field or tab, whose label takes the accent while it is focused. */
		function focusable(name: string): { onFocus: () => void; onBlur: () => void } {
			return {
				onFocus: () => (focusedField.value = name),
				onBlur: () => {
					if (focusedField.value === name) focusedField.value = null;
				},
			};
		}

		/**
		 * A field's rule: the accent while focused, solid white while hovered or holding a value, and
		 * subtle gray while it shows its placeholder.
		 */
		function fieldRule(name: string, value: string): Rule {
			return rule(
				focusedField.value === name
					? 'accentcolor'
					: hoveredField.value === name || value !== ''
						? BRIGHT
						: SUBTLE_RULE,
			);
		}

		function toggle(id: number) {
			tasks.value = tasks.value.map((task) =>
				task.id === id ? { ...task, done: !task.done } : task,
			);
		}

		function selectFilter(next: Filter) {
			if (next !== filter.value) {
				filter.value = next;
				tasks.value = complete(tasks.value, 'tabs');
			}
		}

		return () => {
			const remaining = tasks.value.filter((task) => !task.done).length;
			// Newest first, with finished tasks sinking to the bottom.
			const visible = tasks.value
				.filter((task) =>
					filter.value === 'all' ? true : filter.value === 'done' ? task.done : !task.done,
				)
				.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);
			const hovered = hoveredField.value;
			const focused = focusedField.value;

			return el(
				'div',
				{
					ref: app,
					style: {
						gap: '3px',
						color: 'white',
						paddingTop: '1px',
						paddingBottom: '1px',
						paddingLeft: '2px',
						paddingRight: '2px',
					},
				},
				el(
					'div',
					{ class: 'app', style: { flexDirection: 'column', gap: '1px' } },
					el(
						'div',
						{ style: { gap: '1px' } },
						el('span', { style: { color: 'cyan' } }, 'tasks'),
						el('span', { style: { color: SUBTLE } }, `· ${remaining} left`),
					),
					field(
						'new',
						{
							...hoverable('draft'),
							style: labelStyle(hovered === 'draft', focused === 'draft'),
							onClick: () => draftInput.value?.focus(),
						},
						// `v-model` compiles to this directive; templates need the compiler.
						withDirectives(
							el('input', {
								ref: draftInput,
								...hoverable('draft'),
								...focusable('draft'),
								style: fieldRule('draft', draft.value),
								name: 'draft',
								placeholder: 'what needs doing?',
								'onUpdate:modelValue': (value: string) => {
									draft.value = value;
									tasks.value = complete(tasks.value, 'input');
								},
								onKeydown: (event: KeyboardEvent) => {
									if (event.key === 'Enter') {
										add();
									}
								},
							}),
							[[vModelText, draft.value]],
						),
						el('button', { name: 'add', onClick: add }, `${ICON_ADD} add`),
					),
					field(
						'show',
						{
							...hoverable(`tab-${filter.value}`),
							style: labelStyle(
								hovered?.startsWith('tab-') ?? false,
								focused?.startsWith('tab-') ?? false,
							),
							onClick: () => tabs[filter.value]?.focus(),
						},
						// The tabs sit flush against each other.
						el(
							'div',
							{},
							...FILTERS.map((option) =>
								el(
									'button',
									{
										key: option,
										ref: (button: unknown) => {
											tabs[option] = button as HTMLButtonElement | null;
										},
										// Only the selected tab is in the tab order; arrow keys move between them.
										tabindex: option === filter.value ? '0' : '-1',
										name: 'filter',
										value: option,
										'aria-pressed': String(option === filter.value),
										...hoverable(`tab-${option}`),
										...focusable(`tab-${option}`),
										style: tabStyle(option === filter.value, hovered === `tab-${option}`),
										onClick: () => selectFilter(option),
										onKeydown: (event: KeyboardEvent) => {
											const next = adjacentFilter(option, event.key);
											if (next) {
												event.preventDefault();
												selectFilter(next);
												tabs[next]?.focus();
											}
										},
									},
									option,
								),
							),
						),
					),
					el(
						'div',
						{ class: 'tasks', style: { flexDirection: 'column', paddingLeft: KEYLINE } },
						visible.length === 0
							? el('span', { style: { color: SUBTLE } }, 'nothing here')
							: visible.map((task) =>
									el(
										'div',
										{
											key: task.id,
											class: task.done ? 'task done' : 'task',
											...hoverable(`task-${task.id}`),
											style: { gap: '1px', cursor: 'pointer' },
											// Clicking a checkbox does not toggle it yet, so the whole row does.
											onClick: () => toggle(task.id),
										},
										el('input', {
											type: 'checkbox',
											// Its mark takes the row's color, checked or not.
											style: { color: rowColor(task) },
											name: `task-${task.id}`,
											checked: task.done,
											onChange: () => toggle(task.id),
										}),
										el(
											'span',
											{
												style: {
													color: rowColor(task),
													textDecoration: task.done ? 'line-through' : '',
													fontWeight: hovered === `task-${task.id}` ? 'bold' : 'normal',
												},
											},
											task.text,
										),
									),
								),
					),
				),
				el(
					'div',
					{ class: 'events', style: { flexDirection: 'column' } },
					el(
						'div',
						{ class: 'pointer', style: { gap: '1px' } },
						el('span', { style: { color: SUBTLE } }, 'pointer'),
						coordinate(pointer.value?.[0]),
						coordinate(pointer.value?.[1]),
					),
					...log.value.map((entry) =>
						el(
							'span',
							{ key: entry.id, style: { color: faded(now.value - entry.at) } },
							entry.text,
						),
					),
				),
			);
		};
	},
});

interface LogEntry {
	id: number;
	text: string;
	at: number;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/** How long, in milliseconds, an event takes to fade out of the log. */
const LOG_LIFETIME = 600;

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/** Pointer coordinates for the log, in the readout's columns. */
function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
}

/** One coordinate of the readout, on a subtle fill. */
function coordinate(value: number | undefined): VNode {
	return el('span', { style: { display: 'flex', backgroundColor: READOUT_FILL } }, padded(value));
}

/** The gray level of the dark terminal background the app's mixes assume. */
const DARK_BACKGROUND = 30;

/** The readout's coordinate fill: the app's white at 0.12 over the terminal's background. */
const READOUT_FILL: ColorValue = whiteOver(0.12);

/** The app's white, fading out with CSS `ease-in` over the log's lifetime. */
function faded(age: number): ColorValue {
	return whiteOver(1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
}

/**
 * White at `opacity` over a dark terminal background, mixed opaque: released tty drops alpha from
 * colors, so the app blends against an assumed background until tty composites.
 */
function whiteOver(opacity: number): ColorValue {
	const level = Math.round(DARK_BACKGROUND + (255 - DARK_BACKGROUND) * opacity);
	return `rgb(${level} ${level} ${level})`;
}

/**
 * CSS `ease-in`, `cubic-bezier(0.42, 0, 1, 1)`: the curve's y where its x is `t`. The curve's x
 * rises monotonically, so bisection finds its parameter.
 * https://drafts.csswg.org/css-easing/#cubic-bezier-easing-functions
 */
function easeIn(t: number): number {
	const bezier = (u: number, p1: number, p2: number): number =>
		3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u ** 2 * p2 + u ** 3;
	let low = 0;
	let high = 1;
	for (let i = 0; i < 20; i++) {
		const mid = (low + high) / 2;
		if (bezier(mid, 0.42, 1) < t) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return bezier((low + high) / 2, 0, 1);
}

const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

/**
 * The tab a key moves to from `option`: the arrows step and wrap, Home and End jump to the ends.
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
function adjacentFilter(option: Filter, key: string): Filter | undefined {
	const index = FILTERS.indexOf(option);
	switch (key) {
		case 'ArrowLeft':
			return FILTERS[(index + FILTERS.length - 1) % FILTERS.length];
		case 'ArrowRight':
			return FILTERS[(index + 1) % FILTERS.length];
		case 'Home':
			return FILTERS[0];
		case 'End':
			return FILTERS.at(-1);
		default:
			return undefined;
	}
}

/** Nerd Font `nf-fa-plus`. */
const ICON_ADD = '\uf067';

/** Labels are padded to one width so every control starts on the same column. */
const LABEL_WIDTH = 5;

/** The column controls start on: the label plus the one-cell gap after it. */
const KEYLINE = `${LABEL_WIDTH + 1}px` as const;

/** A row with a label in the left gutter and its controls on the keyline. */
function field(
	label: string,
	labelProps: Record<string, unknown>,
	...controls: VNodeChild[]
): VNode {
	return el(
		'div',
		{ style: { gap: '1px' } },
		// A flex box rather than inline text, so the label is a pointer target of its own.
		el(
			'span',
			{
				class: 'label',
				...labelProps,
				style: { display: 'flex', ...(labelProps.style as object) },
			},
			label.padEnd(LABEL_WIDTH),
		),
		...controls,
	);
}

/**
 * A label follows its controls: bold in the accent while one is focused, bold bright white while
 * one or the label itself is hovered, and subtle otherwise.
 */
function labelStyle(
	hovered: boolean,
	focused: boolean,
): { color: ColorValue; fontWeight: 'bold' | 'normal' } {
	return {
		color: focused ? 'accentcolor' : hovered ? '-ansi-bright-white' : SUBTLE,
		fontWeight: focused || hovered ? 'bold' : 'normal',
	};
}

/** Subtle text: the app's white at half opacity. */
const SUBTLE: ColorValue = whiteOver(0.5);

/**
 * The resting rule under fields and tabs, a little darker than SUBTLE text.
 */
const SUBTLE_RULE: ColorValue = 'gray';

/** The rule under a hovered field or tab. */
const BRIGHT: ColorValue = 'white';

interface Rule {
	borderStyle: 'solid';
	borderColor: ColorValue;
	borderTopWidth: '0px';
	borderRightWidth: '0px';
	borderLeftWidth: '0px';
	borderBottomWidth: 'thin';
}

/**
 * A thin bottom border, which a terminal draws as an underline across the box's bottom row, so it
 * takes no space. Every other side's width is zeroed, since border widths start at one cell.
 */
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

/**
 * Inactive tabs sit flat on a subtle rule, and their rule and text brighten while hovered. The
 * selected tab keeps the button's accent fill with no rule, and its text stays AccentColorText even
 * once clicking it has focused it, where the UA's focused-button text would otherwise turn it white.
 */
function tabStyle(
	selected: boolean,
	hovered: boolean,
): Partial<Rule> & { backgroundColor?: ColorValue; color?: ColorValue } {
	if (selected) {
		return { color: 'accentcolortext' };
	}
	return {
		...rule(hovered ? BRIGHT : SUBTLE_RULE),
		backgroundColor: 'transparent',
		color: hovered ? BRIGHT : SUBTLE,
	};
}

/** `tasks` with every unfinished task that completes on `event` checked off. */
function complete(tasks: Task[], event: Task['completesOn']): Task[] {
	if (event === undefined || !tasks.some((task) => !task.done && task.completesOn === event)) {
		return tasks;
	}
	return tasks.map((task) =>
		!task.done && task.completesOn === event ? { ...task, done: true } : task,
	);
}

function rowColor(task: Task): ColorValue {
	return task.done ? SUBTLE : 'white';
}

/** `h` with its children spread after the props, as Preact's takes them; Vue's types want one array. */
function el(tag: string, props: Record<string, unknown> | null, ...children: VNodeChild[]): VNode {
	return h(tag, props, children);
}

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	const app = createApp(App, { ...props });
	// Vue's container type is lib.dom's; @clack/ui implements the members it calls.
	app.mount(root as unknown as Parameters<typeof app.mount>[0]);
	return () => app.unmount();
}
