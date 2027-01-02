import { useId } from 'preact/hooks';
import { FILTERS, type TaskList } from '../model.ts';
import { Field } from './field.tsx';

/**
 * The filter as a radio group, drawn as tabs: each option is a radio button inside its `<label>`, and app.css
 * hides the mark and fills the checked option's label. The group is one Tab stop, and the arrow keys check the
 * next option and focus it, so the filter follows them with no key handling here.
 */
export function FilterTabs({ list }: { list: TaskList }) {
	const id = useId();
	const filter = list.filter.value;
	return (
		// The gutter label names the checked option, so clicking it focuses the group.
		<Field label="show" for={`${id}-${filter}`}>
			{/* The tabs sit flush against each other. */}
			<div class="tabs" role="radiogroup" aria-label="show">
				{FILTERS.map((option) => (
					<label key={option} class="tab">
						<input
							type="radio"
							id={`${id}-${option}`}
							name="filter"
							value={option}
							data-hints="tabs"
							checked={option === filter}
							onChange={() => list.select(option)}
						/>
						{option}
					</label>
				))}
			</div>
		</Field>
	);
}
