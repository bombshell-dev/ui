import { useRef } from 'preact/hooks';
import { FILTERS, type Filter, type TaskList } from '../model.ts';
import { Field } from './field.tsx';

/**
 * The filter as tabs with a roving tabindex: only the selected tab is in the tab order, and the
 * arrow keys, Home and End move the selection and focus with it.
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
export function FilterTabs({ list }: { list: TaskList }) {
	const tabs = useRef<Partial<Record<Filter, HTMLButtonElement | null>>>({});
	const filter = list.filter.value;
	return (
		<Field label="show" onLabelClick={() => tabs.current[filter]?.focus()}>
			{/* The tabs sit flush against each other. */}
			<div class="tabs" role="tablist" aria-label="show">
				{FILTERS.map((option) => (
					<button
						key={option}
						ref={(button) => {
							tabs.current[option] = button;
						}}
						tabIndex={option === filter ? 0 : -1}
						name="filter"
						data-hints="tabs"
						value={option}
						role="tab"
						aria-selected={option === filter ? 'true' : 'false'}
						onClick={() => list.select(option)}
						onKeyDown={(event) => {
							const next = adjacentFilter(option, event.key);
							if (next) {
								event.preventDefault();
								list.select(next);
								tabs.current[next]?.focus();
							}
						}}
					>
						{option}
					</button>
				))}
			</div>
		</Field>
	);
}

/** The tab a key moves to from `option`: the arrows step and wrap, Home and End jump to the ends. */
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
