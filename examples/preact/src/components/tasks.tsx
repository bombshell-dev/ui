import type { Task, TaskList } from '../model.ts';

/** The tasks the filter shows, or a note when there are none. */
export function Tasks({ list }: { list: TaskList }) {
	const visible = list.visible.value;
	return (
		<div class="tasks">
			{visible.length === 0 ? (
				<span class="subtle">nothing here</span>
			) : (
				visible.map((task) => (
					<TaskRow
						key={task.id}
						task={task}
						added={task.id === list.added.value}
						onToggle={() => list.toggle(task.id)}
					/>
				))
			)}
		</div>
	);
}

/** One task: highlighted as it's added, bold while hovered, faded and struck out once done. */
function TaskRow({ task, added, onToggle }: { task: Task; added: boolean; onToggle: () => void }) {
	const classes = ['task', task.done && 'done', added && 'added'].filter(Boolean).join(' ');
	return (
		// The row is the checkbox's label, so a click anywhere on it toggles the checkbox.
		<label class={classes}>
			<input
				type="checkbox"
				name={`task-${task.id}`}
				data-hints="checkbox"
				checked={task.done}
				onChange={onToggle}
			/>
			<span>{task.text}</span>
		</label>
	);
}
