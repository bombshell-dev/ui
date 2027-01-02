import type { Element } from '@clack/ui';
import { useActiveElement, useHeldKeys } from '../hooks.ts';

/** What a control's keys do, by its `data-hints` attribute. */
export type HintsFor = 'draft' | 'tabs' | 'add' | 'checkbox' | 'swatches';

interface Shortcut {
	/** The keys as the keycap shows them. */
	keys: string;
	action: string;
	/** The keys' names, as `useHeldKeys` gives them. */
	names: readonly string[];
}

const NEXT: Shortcut = { keys: '⇥', action: 'next', names: ['Tab'] };
const QUIT: Shortcut = { keys: '^c', action: 'quit', names: ['^c'] };
const ACCENT: Shortcut = { keys: 't', action: 'accent', names: ['t'] };

/** The shortcuts each kind of control answers to. Buttons click on Enter or Space, checkboxes on Space. */
const SHORTCUTS: Record<HintsFor | 'none', readonly Shortcut[]> = {
	none: [{ ...NEXT, action: 'focus' }, ACCENT, QUIT],
	draft: [{ keys: '↵', action: 'add', names: ['Enter'] }, NEXT, QUIT],
	tabs: [{ keys: '←→', action: 'filter', names: ['ArrowLeft', 'ArrowRight'] }, NEXT, QUIT],
	add: [{ keys: '↵ ␣', action: 'add', names: ['Enter', ' '] }, NEXT, QUIT],
	checkbox: [{ keys: '␣', action: 'toggle', names: [' '] }, NEXT, QUIT],
	swatches: [
		{ keys: '←→', action: 'pick', names: ['ArrowLeft', 'ArrowRight'] },
		{ keys: '↵', action: 'keep', names: ['Enter'] },
		{ keys: 'esc', action: 'undo', names: ['Escape'] },
	],
};

/**
 * The keyboard shortcuts for the focused control, each key in a keycap, which app.css inverts while the key
 * is held.
 */
export function Hints() {
	const active = useActiveElement();
	const held = useHeldKeys();
	return (
		<div className="hints">
			{SHORTCUTS[hintsFor(active)].map((shortcut) => (
				<Hint
					key={shortcut.keys}
					shortcut={shortcut}
					held={shortcut.names.some((name) => held.has(name))}
				/>
			))}
		</div>
	);
}

function hintsFor(element: Element | null): HintsFor | 'none' {
	const hints = element?.getAttribute('data-hints');
	return hints !== null && hints !== undefined && hints in SHORTCUTS ? (hints as HintsFor) : 'none';
}

/** A keyboard shortcut: its keys in a `kbd`, then what they do. */
function Hint({ shortcut: { keys, action }, held }: { shortcut: Shortcut; held: boolean }) {
	return (
		<span className="hint">
			{/* The keycap sits in the sidebar's label column, so the action lines up with the log's values. */}
			<span className="keys">
				<kbd className={held ? 'held' : undefined}>{keys}</kbd>
			</span>
			<span className="subtle">{action}</span>
		</span>
	);
}
