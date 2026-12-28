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
					<TaskRow key={task.id} task={task} onToggle={() => list.toggle(task.id)} />
				))
			)}
		</div>
	);
}

/** One task: bold while hovered, faded and struck out once done. */
function TaskRow({ task, onToggle }: { task: Task; onToggle: () => void }) {
	return (
		// Clicking a checkbox doesn't toggle it yet, so the whole row does.
		<div class={task.done ? 'task done' : 'task'} onClick={onToggle}>
			<input type="checkbox" name={`task-${task.id}`} checked={task.done} onChange={onToggle} />
			<span>{task.text}</span>
		</div>
	);
}
