import type { Element } from '@clack/ui';
import { useActiveElement } from '../hooks.ts';

/** What a control's keys do, by its `data-hints` attribute. */
export type HintsFor = 'draft' | 'tabs' | 'control';

interface Shortcut {
	keys: string;
	action: string;
}

const NEXT: Shortcut = { keys: '⇥', action: 'next' };
const QUIT: Shortcut = { keys: '^c', action: 'quit' };

/**
 * The shortcuts each kind of control answers to. Buttons and checkboxes don't take Enter or Space yet
 * (ui#11), so they only offer Tab.
 */
const SHORTCUTS: Record<HintsFor | 'none', readonly Shortcut[]> = {
	none: [{ keys: '⇥', action: 'focus' }, QUIT],
	draft: [{ keys: '↵', action: 'add' }, NEXT, QUIT],
	tabs: [{ keys: '←→', action: 'filter' }, NEXT, QUIT],
	control: [NEXT, QUIT],
};

/** The keyboard shortcuts for the focused control, each key in a keycap. */
export function Hints() {
	const active = useActiveElement();
	return (
		<div class="hints">
			{SHORTCUTS[hintsFor(active.value)].map(({ keys, action }) => (
				<Hint key={keys} keys={keys} action={action} />
			))}
		</div>
	);
}

function hintsFor(element: Element | null): HintsFor | 'none' {
	const hints = element?.getAttribute('data-hints');
	return hints === 'draft' || hints === 'tabs' || hints === 'control' ? hints : 'none';
}

/** A keyboard shortcut: its keys in a `kbd`, then what they do. */
function Hint({ keys, action }: Shortcut) {
	return (
		<span class="hint">
			<kbd>{keys}</kbd>
			<span class="subtle">{action}</span>
		</span>
	);
}
