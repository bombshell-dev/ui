import { useRef } from 'preact/hooks';
import type { TaskList } from '../model.ts';
import { Field } from './field.tsx';

/** Nerd Font `nf-fa-plus`. */
const ICON_ADD = '\uf067';

/** The draft field and its add button. Enter in the field adds the task too. */
export function NewTask({ list }: { list: TaskList }) {
	const input = useRef<HTMLInputElement>(null);
	const draft = list.draft.value;
	return (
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
				onKeyDown={(event) => {
					if (event.key === 'Enter') {
						list.add();
					}
				}}
			/>
			<button name="add" data-hints="control" onClick={() => list.add()}>
				{`${ICON_ADD} add`}
			</button>
		</Field>
	);
}
