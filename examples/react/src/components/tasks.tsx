import type { TaskList } from '../app.tsx';
import { visible, type Task } from '../model.ts';

/** The tasks the filter shows, or a note when there are none. */
export function Tasks({ list }: { list: TaskList }) {
	const shown = visible(list.state);
	return (
		<div className="tasks">
			{shown.length === 0 ? (
				<span className="subtle">nothing here</span>
			) : (
				shown.map((task) => (
					<TaskRow
						key={task.id}
						task={task}
						added={task.id === list.state.added}
						onToggle={() => list.dispatch({ type: 'toggle', id: task.id })}
					/>
				))
			)}
		</div>
	);
}

/** One task: highlighted as it's added, and bold while hovered. app.css fades and strikes out a checked one. */
function TaskRow({ task, added, onToggle }: { task: Task; added: boolean; onToggle: () => void }) {
	return (
		// The row is the checkbox's label, so a click anywhere on it toggles the checkbox.
		<label className={added ? 'task added' : 'task'}>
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
