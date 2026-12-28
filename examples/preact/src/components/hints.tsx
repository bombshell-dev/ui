import type { Element } from '@clack/ui';
import { useActiveElement, useHeldKeys } from '../hooks.ts';

/** What a control's keys do, by its `data-hints` attribute. */
export type HintsFor = 'draft' | 'tabs' | 'control';

interface Shortcut {
	/** The keys as the keycap shows them. */
	keys: string;
	action: string;
	/** The keys' names, as `useHeldKeys` gives them. */
	names: readonly string[];
}

const NEXT: Shortcut = { keys: '⇥', action: 'next', names: ['Tab'] };
const QUIT: Shortcut = { keys: '^c', action: 'quit', names: ['^c'] };

/**
 * The shortcuts each kind of control answers to. Buttons and checkboxes don't take Enter or Space yet
 * (ui#11), so they only offer Tab.
 */
const SHORTCUTS: Record<HintsFor | 'none', readonly Shortcut[]> = {
	none: [{ ...NEXT, action: 'focus' }, QUIT],
	draft: [{ keys: '↵', action: 'add', names: ['Enter'] }, NEXT, QUIT],
	tabs: [{ keys: '←→', action: 'filter', names: ['ArrowLeft', 'ArrowRight'] }, NEXT, QUIT],
	control: [NEXT, QUIT],
};

/**
 * The keyboard shortcuts for the focused control, each key in a keycap, which app.css inverts while the key
 * is held.
 */
export function Hints() {
	const active = useActiveElement();
	const held = useHeldKeys();
	return (
		<div class="hints">
			{SHORTCUTS[hintsFor(active.value)].map((shortcut) => (
				<Hint
					key={shortcut.keys}
					shortcut={shortcut}
					held={shortcut.names.some((name) => held.value.has(name))}
				/>
			))}
		</div>
	);
}

function hintsFor(element: Element | null): HintsFor | 'none' {
	const hints = element?.getAttribute('data-hints');
	return hints === 'draft' || hints === 'tabs' || hints === 'control' ? hints : 'none';
}

/** A keyboard shortcut: its keys in a `kbd`, then what they do. */
function Hint({ shortcut: { keys, action }, held }: { shortcut: Shortcut; held: boolean }) {
	return (
		<span class="hint">
			<kbd class={held ? 'held' : undefined}>{keys}</kbd>
			<span class="subtle">{action}</span>
		</span>
	);
}
