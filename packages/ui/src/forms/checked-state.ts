import type { HTMLElement } from '../dom.ts';
import { getBuiltInInternals } from './element-internals.ts';

/** Keep the user agent's `checked` state, which `:checked` matches, in step with checkedness or selectedness. */
export function syncCheckedState(element: HTMLElement, checked: boolean): void {
	const { states } = getBuiltInInternals(element);
	if (checked) {
		states.add('checked');
	} else {
		states.delete('checked');
	}
}
