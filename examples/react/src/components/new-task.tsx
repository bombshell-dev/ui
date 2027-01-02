import { useId } from 'react';
import type { TaskList } from '../app.tsx';
import { Field } from './field.tsx';

/** Nerd Font `nf-fa-plus`. */
const ICON_ADD = '\uf067';

/** The draft field and its add button, in a form: Enter in the field submits it, as the button does. */
export function NewTask({ list }: { list: TaskList }) {
	const id = useId();
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				list.dispatch({ type: 'add' });
			}}
		>
			<Field label="new" for={id}>
				<input
					id={id}
					name="draft"
					data-hints="draft"
					placeholder="what needs doing?"
					value={list.state.draft}
					// React's `onChange` on a text field follows every `input` event.
					onChange={(event) => list.dispatch({ type: 'type', text: event.currentTarget.value })}
				/>
				<button name="add" data-hints="add">
					{`${ICON_ADD} add`}
				</button>
			</Field>
		</form>
	);
}
