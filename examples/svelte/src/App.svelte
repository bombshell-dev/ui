<script>
	/** @type {{ tasks?: { id: number; text: string; done: boolean }[]; notes?: string }} */
	let { tasks: initialTasks = [], notes: initialNotes = '' } = $props();

	let tasks = $state(initialTasks);
	let draft = $state('');
	let filter = $state('all');
	let notes = $state(initialNotes);
	let hovered = $state(null);
	let pointer = $state('move the mouse');

	let remaining = $derived(tasks.filter((task) => !task.done).length);
	let visible = $derived(
		tasks.filter((task) => (filter === 'all' ? true : filter === 'done' ? task.done : !task.done)),
	);

	function add() {
		const text = draft.trim();
		if (text === '') {
			return;
		}
		const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
		tasks = [...tasks, { id, text, done: false }];
		draft = '';
	}

	function toggle(id) {
		tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
	}

	function rowColor(task) {
		return hovered === task.id ? 'yellow' : task.done ? 'gray' : 'white';
	}
</script>

<div
	class="app"
	style="flex-direction: column; color: white"
	onpointermove={(event) => (pointer = `pointer ${event.clientX},${event.clientY}`)}
	onpointerdown={(event) => (pointer = `button ${event.button} down ${event.clientX},${event.clientY}`)}
>
	<span style="color: cyan">tasks · {remaining} left</span>
	<div style="gap: 1px">
		<span style="color: gray">new</span>
		<input
			name="draft"
			bind:value={draft}
			onkeydown={(event) => {
				if (event.key === 'Enter') {
					add();
				}
			}}
		/>
		<span>{draft === '' ? '…' : draft}</span>
		<button onclick={add} style="color: cyan">[add]</button>
	</div>
	<!-- Any `value` on a select (bound or not) makes Svelte watch its options with a global
	     MutationObserver, which @clack/ui lacks, so the select stays uncontrolled. -->
	<select name="filter" onchange={(event) => (filter = event.currentTarget.value)}>
		<option value="all">all</option>
		<option value="active">active</option>
		<option value="done">done</option>
	</select>
	<span style="color: gray">showing {filter}</span>
	{#each visible as task (task.id)}
		<div
			class={task.done ? 'task done' : 'task'}
			style="gap: 1px; cursor: pointer"
			onclick={() => toggle(task.id)}
			onpointerenter={() => (hovered = task.id)}
			onpointerleave={() => {
				if (hovered === task.id) hovered = null;
			}}
		>
			<input type="checkbox" name="task-{task.id}" checked={task.done} onchange={() => toggle(task.id)} />
			<span style="color: {rowColor(task)}">{task.done ? '[x]' : '[ ]'}</span>
			<span style="color: {rowColor(task)}">{task.text}</span>
		</div>
	{:else}
		<span style="color: gray">nothing here</span>
	{/each}
	<textarea name="notes" bind:value={notes}></textarea>
	<span style="color: gray">notes · {notes.length} chars</span>
	<span style="color: magenta">{pointer}</span>
</div>
