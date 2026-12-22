<script>
	// The compiled component lands in `.cache/`, so the helpers are imported from there.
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
	} from '../src/demo.ts';

	/** @type {{ tasks?: import('../src/demo.ts').Task[] }} */
	let { tasks: initialTasks = [] } = $props();

	let tasks = $state(initialTasks);
	let draft = $state('');
	/** @type {import('../src/demo.ts').Filter} */
	let filter = $state('all');
	/** @type {string | null} */
	let hoveredField = $state(null);
	/** @type {string | null} */
	let focusedField = $state(null);
	/** @type {readonly [number, number] | null} */
	let pointer = $state(null);
	/** @type {readonly import('../src/demo.ts').LogEntry[]} */
	let log = $state([]);
	let now = $state(performance.now());
	/** @type {any} */
	let app = $state();
	/** @type {any} */
	let draftInput = $state();
	/** @type {Record<string, any>} */
	const tabs = {};
	let nextEntry = 0;

	let remaining = $derived(tasks.filter((task) => !task.done).length);
	// Newest first, with finished tasks sinking to the bottom.
	let visible = $derived(
		tasks
			.filter((task) => (filter === 'all' ? true : filter === 'done' ? task.done : !task.done))
			.toSorted((a, b) => Number(a.done) - Number(b.done) || b.id - a.id),
	);

	// The readout listens on the document, so it tracks the pointer over every cell, not just the app.
	$effect(() => {
		const document = app?.ownerDocument;
		if (!document) {
			return;
		}
		/** @param {string} text @param {number} [x] @param {number} [y] */
		const record = (text, x, y) => {
			if (x !== undefined && y !== undefined) {
				pointer = [x, y];
			}
			const at = performance.now();
			const id = nextEntry++;
			now = at;
			log = [{ id, text, at }, ...log].slice(0, LOG_LIMIT);
		};
		/** @type {[string, (event: any) => void][]} */
		const listeners = [
			['pointermove', (event) => (pointer = [event.clientX, event.clientY])],
			[
				'pointerdown',
				(event) =>
					record(`down ${event.button} ${coords(event.clientX, event.clientY)}`, event.clientX, event.clientY),
			],
			[
				'pointerup',
				(event) =>
					record(`up   ${event.button} ${coords(event.clientX, event.clientY)}`, event.clientX, event.clientY),
			],
			[
				'click',
				(event) => record(`click  ${coords(event.clientX, event.clientY)}`, event.clientX, event.clientY),
			],
			[
				'wheel',
				(event) =>
					record(
						`wheel${event.deltaY < 0 ? '↑' : '↓'} ${coords(event.clientX, event.clientY)}`,
						event.clientX,
						event.clientY,
					),
			],
			['keydown', (event) => record(`key  ${event.key}`)],
		];
		for (const [type, listener] of listeners) {
			document.addEventListener(type, listener);
		}
		return () => {
			for (const [type, listener] of listeners) {
				document.removeEventListener(type, listener);
			}
		};
	});

	// While any entry is still fading, step the fade on each animation frame and drop the entries
	// that have faded out.
	let fading = $derived(log.length > 0);
	$effect(() => {
		const window = app?.ownerDocument.defaultView;
		if (!fading || !window) {
			return;
		}
		let frame = window.requestAnimationFrame(function step(/** @type {number} */ timestamp) {
			now = timestamp;
			log = log.filter((entry) => timestamp - entry.at < LOG_LIFETIME);
			frame = window.requestAnimationFrame(step);
		});
		return () => window.cancelAnimationFrame(frame);
	});

	function add() {
		const text = draft.trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
		tasks = [...tasks, { id, text, done: false }];
		draft = '';
	}

	/** @param {string} name */
	const enter = (name) => () => (hoveredField = name);
	/** @param {string} name */
	const leave = (name) => () => (hoveredField = hoveredField === name ? null : hoveredField);
	/** @param {string} name */
	const focus = (name) => () => (focusedField = name);
	/** @param {string} name */
	const blur = (name) => () => (focusedField = focusedField === name ? null : focusedField);

	/**
	 * A field's rule: the accent while focused, solid white while hovered or holding a value, and
	 * subtle gray while it shows its placeholder.
	 * @param {string} name @param {string} value
	 */
	function fieldRule(name, value) {
		return css(
			rule(
				focusedField === name
					? 'accentcolor'
					: hoveredField === name || value !== ''
						? BRIGHT
						: SUBTLE_RULE,
			),
		);
	}

	/** @param {number} id */
	function toggle(id) {
		tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
	}

	/** @param {import('../src/demo.ts').Filter} next */
	function selectFilter(next) {
		if (next !== filter) {
			filter = next;
			tasks = complete(tasks, 'tabs');
		}
	}

	/** @param {import('../src/demo.ts').Filter} option @param {KeyboardEvent} event */
	function moveTab(option, event) {
		const next = adjacentFilter(option, event.key);
		if (next) {
			event.preventDefault();
			selectFilter(next);
			tabs[next]?.focus();
		}
	}
</script>

<div
	bind:this={app}
	style={css({
		gap: '3px',
		color: 'white',
		paddingTop: '1px',
		paddingBottom: '1px',
		paddingLeft: '2px',
		paddingRight: '2px',
	})}
>
	<div class="app" style={css({ flexDirection: 'column', gap: '1px' })}>
		<div style="gap: 1px">
			<span style="color: cyan">tasks</span>
			<span style={css({ color: SUBTLE })}>· {remaining} left</span>
		</div>
		<!-- A label in the left gutter and its controls on the keyline. Labels are flex boxes rather
		than inline text, so each is a pointer target of its own. -->
		<div style="gap: 1px">
			<span
				class="label"
				style={css({ display: 'flex', ...labelStyle(hoveredField === 'draft', focusedField === 'draft') })}
				onpointerenter={enter('draft')}
				onpointerleave={leave('draft')}
				onclick={() => draftInput?.focus()}>{'new'.padEnd(LABEL_WIDTH)}</span
			>
			<input
				bind:this={draftInput}
				bind:value={draft}
				style={fieldRule('draft', draft)}
				name="draft"
				placeholder="what needs doing?"
				onpointerenter={enter('draft')}
				onpointerleave={leave('draft')}
				onfocus={focus('draft')}
				onblur={blur('draft')}
				oninput={() => (tasks = complete(tasks, 'input'))}
				onkeydown={(event) => {
					if (event.key === 'Enter') {
						add();
					}
				}}
			/>
			<button name="add" onclick={add}>{ICON_ADD} add</button>
		</div>
		<div style="gap: 1px">
			<span
				class="label"
				style={css({
					display: 'flex',
					...labelStyle(hoveredField?.startsWith('tab-') ?? false, focusedField?.startsWith('tab-') ?? false),
				})}
				onpointerenter={() => (hoveredField = `tab-${filter}`)}
				onpointerleave={() => (hoveredField = hoveredField === `tab-${filter}` ? null : hoveredField)}
				onclick={() => tabs[filter]?.focus()}>{'show'.padEnd(LABEL_WIDTH)}</span
			>
			<!-- The tabs sit flush against each other. -->
			<div>
				{#each FILTERS as option (option)}
					<!-- Only the selected tab is in the tab order; arrow keys move between them. -->
					<button
						bind:this={tabs[option]}
						tabindex={option === filter ? 0 : -1}
						name="filter"
						value={option}
						aria-pressed={String(option === filter)}
						style={css(tabStyle(option === filter, hoveredField === `tab-${option}`))}
						onpointerenter={enter(`tab-${option}`)}
						onpointerleave={leave(`tab-${option}`)}
						onfocus={focus(`tab-${option}`)}
						onblur={blur(`tab-${option}`)}
						onclick={() => selectFilter(option)}
						onkeydown={(event) => moveTab(option, event)}>{option}</button
					>
				{/each}
			</div>
		</div>
		<div class="tasks" style={css({ flexDirection: 'column', paddingLeft: KEYLINE })}>
			{#each visible as task (task.id)}
				<!-- Clicking a checkbox does not toggle it yet, so the whole row does. -->
				<div
					class={task.done ? 'task done' : 'task'}
					style="gap: 1px; cursor: pointer"
					onpointerenter={enter(`task-${task.id}`)}
					onpointerleave={leave(`task-${task.id}`)}
					onclick={() => toggle(task.id)}
				>
					<!-- Its mark takes the row's color, checked or not. -->
					<input
						type="checkbox"
						style={css({ color: rowColor(task) })}
						name={`task-${task.id}`}
						checked={task.done}
						onchange={() => toggle(task.id)}
					/>
					<span
						style={css({
							color: rowColor(task),
							textDecoration: task.done ? 'line-through' : '',
							fontWeight: hoveredField === `task-${task.id}` ? 'bold' : 'normal',
						})}>{task.text}</span
					>
				</div>
			{:else}
				<span style={css({ color: SUBTLE })}>nothing here</span>
			{/each}
		</div>
	</div>
	<div class="events" style="flex-direction: column">
		<div class="pointer" style="gap: 1px">
			<span style={css({ color: SUBTLE })}>pointer</span>
			<span style={css({ display: 'flex', backgroundColor: READOUT_FILL })}>{padded(pointer?.[0])}</span>
			<span style={css({ display: 'flex', backgroundColor: READOUT_FILL })}>{padded(pointer?.[1])}</span>
		</div>
		{#each log as entry (entry.id)}
			<span style={css({ color: faded(now - entry.at) })}>{entry.text}</span>
		{/each}
	</div>
</div>
