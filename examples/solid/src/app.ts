import { createEffect, createSignal, For, onCleanup, onMount, Show, type JSX } from 'solid-js';
import { delegateEvents, DelegatedEvents, render } from 'solid-js/web';
import html from 'solid-js/html';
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

/** The Preact example's task list, written with Solid signals and tagged templates (no JSX build). */
export function App(props: AppProps): JSX.Element {
	const [tasks, setTasks] = createSignal(props.tasks ?? []);
	const [draft, setDraft] = createSignal('');
	const [filter, setFilter] = createSignal<Filter>('all');
	const [hoveredField, setHoveredField] = createSignal<string | null>(null);
	const [focusedField, setFocusedField] = createSignal<string | null>(null);
	const [pointer, setPointer] = createSignal<readonly [x: number, y: number] | null>(null);
	const [log, setLog] = createSignal<readonly LogEntry[]>([]);
	const [now, setNow] = createSignal(performance.now());
	let app: Element | undefined;
	let draftInput: HTMLInputElement | undefined;
	const tabs: Partial<Record<Filter, HTMLButtonElement>> = {};
	let nextEntry = 0;

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	onMount(() => {
		const document = app?.ownerDocument;
		if (!document) {
			return;
		}
		const record = (text: string, x?: number, y?: number): void => {
			if (x !== undefined && y !== undefined) {
				setPointer([x, y]);
			}
			const at = performance.now();
			const id = nextEntry++;
			setNow(at);
			setLog((entries) => [{ id, text, at }, ...entries].slice(0, LOG_LIMIT));
		};
		const listeners: [string, (event: Event) => void][] = [
			[
				'pointermove',
				(event) => {
					const { clientX, clientY } = event as PointerEvent;
					setPointer([clientX, clientY]);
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
		onCleanup(() => {
			for (const [type, listener] of listeners) {
				document.removeEventListener(type, listener);
			}
		});
	});

	// While any entry is still fading, step the fade on each animation frame and drop the entries
	// that have faded out.
	createEffect(() => {
		const window = app?.ownerDocument.defaultView;
		if (log().length === 0 || !window) {
			return;
		}
		let frame = window.requestAnimationFrame(function step(timestamp) {
			setNow(timestamp);
			setLog((entries) => entries.filter((entry) => timestamp - entry.at < LOG_LIFETIME));
			frame = window.requestAnimationFrame(step);
		});
		onCleanup(() => window.cancelAnimationFrame(frame));
	});

	const remaining = (): number => tasks().filter((task) => !task.done).length;
	// Newest first, with finished tasks sinking to the bottom.
	const visible = (): Task[] =>
		tasks()
			.filter((task) => (filter() === 'all' ? true : filter() === 'done' ? task.done : !task.done))
			.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);

	function add() {
		const text = draft().trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks().map((task) => task.id)) + 1;
		setTasks([...tasks(), { id, text, done: false }]);
		setDraft('');
	}

	/** Tracks the pointer over a field or tab, whose rule brightens while it is hovered. */
	function hoverable(name: string | (() => string)): {
		onPointerEnter: () => void;
		onPointerLeave: () => void;
	} {
		const key = typeof name === 'string' ? () => name : name;
		return {
			onPointerEnter: () => void setHoveredField(key()),
			onPointerLeave: () => void setHoveredField((current) => (current === key() ? null : current)),
		};
	}

	/** Tracks focus on a field or tab, whose label takes the accent while it is focused. */
	function focusable(name: string): { onFocus: () => void; onBlur: () => void } {
		return {
			onFocus: () => void setFocusedField(name),
			onBlur: () => void setFocusedField((current) => (current === name ? null : current)),
		};
	}

	/**
	 * A field's rule: the accent while focused, solid white while hovered or holding a value, and
	 * subtle gray while it shows its placeholder.
	 */
	function fieldRule(name: string, value: string): Record<string, string> {
		return css(
			rule(
				focusedField() === name
					? 'accentcolor'
					: hoveredField() === name || value !== ''
						? BRIGHT
						: SUBTLE_RULE,
			),
		);
	}

	function toggle(id: number) {
		setTasks(tasks().map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
	}

	function selectFilter(next: Filter) {
		if (next !== filter()) {
			setFilter(next);
			setTasks((current) => complete(current, 'tabs'));
		}
	}

	return html`
		<div
			ref=${(element: Element) => (app = element)}
			style=${css({
				gap: '3px',
				color: 'white',
				paddingTop: '1px',
				paddingBottom: '1px',
				paddingLeft: '2px',
				paddingRight: '2px',
			})}
		>
			<div class="app" style=${css({ flexDirection: 'column', gap: '1px' })}>
				<div style=${css({ gap: '1px' })}>
					<span style=${css({ color: 'cyan' })}>tasks</span>
					<span style=${css({ color: SUBTLE })}>${() => `· ${remaining()} left`}</span>
				</div>
				${field(
					'new',
					{
						...hoverable('draft'),
						style: () => labelStyle(hoveredField() === 'draft', focusedField() === 'draft'),
						onClick: () => draftInput?.focus(),
					},
					html`<input
						ref=${(input: HTMLInputElement) => (draftInput = input)}
						onPointerEnter=${hoverable('draft').onPointerEnter}
						onPointerLeave=${hoverable('draft').onPointerLeave}
						onFocus=${focusable('draft').onFocus}
						onBlur=${focusable('draft').onBlur}
						style=${() => fieldRule('draft', draft())}
						name="draft"
						placeholder="what needs doing?"
						value=${draft}
						onInput=${(event: Event) => {
							setDraft((event.currentTarget as HTMLInputElement).value);
							setTasks((current) => complete(current, 'input'));
						}}
						onKeyDown=${(event: KeyboardEvent) => {
							if (event.key === 'Enter') {
								add();
							}
						}}
					/>` as JSX.Element,
					html`<button name="add" onClick=${add}>${`${ICON_ADD} add`}</button>` as JSX.Element,
				)}
				${field(
					'show',
					{
						...hoverable(() => `tab-${filter()}`),
						style: () =>
							labelStyle(
								hoveredField()?.startsWith('tab-') ?? false,
								focusedField()?.startsWith('tab-') ?? false,
							),
						onClick: () => tabs[filter()]?.focus(),
					},
					// The tabs sit flush against each other.
					html`<div>
						${FILTERS.map(
							(option) =>
								html`<button
									ref=${(button: HTMLButtonElement) => (tabs[option] = button)}
									tabindex=${() => (option === filter() ? '0' : '-1')}
									name="filter"
									value=${option}
									aria-pressed=${() => String(option === filter())}
									onPointerEnter=${hoverable(`tab-${option}`).onPointerEnter}
									onPointerLeave=${hoverable(`tab-${option}`).onPointerLeave}
									onFocus=${focusable(`tab-${option}`).onFocus}
									onBlur=${focusable(`tab-${option}`).onBlur}
									style=${() =>
										css(tabStyle(option === filter(), hoveredField() === `tab-${option}`))}
									onClick=${() => selectFilter(option)}
									onKeyDown=${(event: KeyboardEvent) => {
										const next = adjacentFilter(option, event.key);
										if (next) {
											event.preventDefault();
											selectFilter(next);
											tabs[next]?.focus();
										}
									}}
								>
									${option}
								</button>`,
						)}
					</div>` as JSX.Element,
				)}
				<div class="tasks" style=${css({ flexDirection: 'column', paddingLeft: KEYLINE })}>
					<${Show}
						when=${() => visible().length > 0}
						fallback=${html`<span style=${css({ color: SUBTLE })}>nothing here</span>`}
					>
						<${For} each=${visible}>
							${(task: Task) => html`
								<div
									class=${() => (task.done ? 'task done' : 'task')}
									onPointerEnter=${hoverable(`task-${task.id}`).onPointerEnter}
									onPointerLeave=${hoverable(`task-${task.id}`).onPointerLeave}
									style=${css({ gap: '1px', cursor: 'pointer' })}
									onClick=${() => toggle(task.id)}
								>
									<input
										type="checkbox"
										style=${() => css({ color: rowColor(task) })}
										name=${`task-${task.id}`}
										checked=${() => task.done}
										onChange=${() => toggle(task.id)}
									/>
									<span
										style=${() =>
											css({
												color: rowColor(task),
												textDecoration: task.done ? 'line-through' : 'none',
												fontWeight: hoveredField() === `task-${task.id}` ? 'bold' : 'normal',
											})}
										>${() => task.text}</span
									>
								</div>
							`}
						<//>
					<//>
				</div>
			</div>
			<div class="events" style=${css({ flexDirection: 'column' })}>
				<div class="pointer" style=${css({ gap: '1px' })}>
					<span style=${css({ color: SUBTLE })}>pointer</span>
					${coordinate(() => pointer()?.[0])} ${coordinate(() => pointer()?.[1])}
				</div>
				<${For} each=${log}>
					${(entry: LogEntry) =>
						html`<span style=${() => css({ color: faded(now() - entry.at) })}>${entry.text}</span>`}
				<//>
			</div>
		</div>
	` as JSX.Element;
}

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
function coordinate(value: () => number | undefined): JSX.Element {
	return html`<span style=${css({ display: 'flex', backgroundColor: READOUT_FILL })}
		>${() => padded(value())}</span
	>` as JSX.Element;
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
	{ style, ...handlers }: { style: () => object } & Record<string, unknown>,
	...controls: JSX.Element[]
): JSX.Element {
	// A flex box rather than inline text, so the label is a pointer target of its own. Next to a
	// spread, Solid reads a function attribute as a getter, so the style stays reactive.
	return html`
		<div style=${css({ gap: '1px' })}>
			<span class="label" ...${handlers} style=${() => css({ display: 'flex', ...style() })}>
				${label.padEnd(LABEL_WIDTH)}
			</span>
			${controls}
		</div>
	` as JSX.Element;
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

/**
 * Solid sets styles with `setProperty`, which takes CSS property names, so camelCase keys become
 * kebab-case.
 */
function css(style: object): Record<string, string> {
	return Object.fromEntries(
		Object.entries(style).map(([key, value]) => [
			key.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
			String(value),
		]),
	);
}

/* oxlint-disable bombshell-dev/exported-function-async -- unmounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// SPIKE: Solid delegates `click`/`input`/`keydown`/`pointer*` once per template, to whichever
	// document was global the first time that template ran. A second UI (a second test) never
	// hears its events without delegating to its own document as well.
	delegateEvents(
		[...DelegatedEvents],
		root.ownerDocument as unknown as Parameters<typeof delegateEvents>[1],
	);
	// Solid's container type is lib.dom's; @clack/ui implements the members it calls.
	return render(() => App(props), root as unknown as Parameters<typeof render>[1]);
}
