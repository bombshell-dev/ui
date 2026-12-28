import { useRef } from 'preact/hooks';
import type { TaskList } from '../model.ts';
import { Field } from './field.tsx';

/** Nerd Font `nf-fa-plus`. */
const ICON_ADD = '\uf067';

/** The draft field and its add button, in a form: Enter in the field submits it, as the button does. */
export function NewTask({ list }: { list: TaskList }) {
	const input = useRef<HTMLInputElement>(null);
	const draft = list.draft.value;
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				list.add();
			}}
		>
			<Field label="new" onLabelClick={() => input.current?.focus()}>
				<input
					ref={input}
					// Stands in for `:not(:placeholder-shown)`, which follows the `value` attribute.
					class={draft === '' ? undefined : 'filled'}
					name="draft"
					data-hints="draft"
					placeholder="what needs doing?"
					value={draft}
					onInput={(event) => list.type(event.currentTarget.value)}
				/>
				<button name="add" data-hints="add">
					{`${ICON_ADD} add`}
				</button>
			</Field>
		</form>
	);
}
