/** The app's keyboard shortcuts, each key in a keycap. */
export function Hints() {
	return (
		<div class="hints">
			<Hint keys="↵" action="add" />
			<Hint keys="←→" action="tabs" />
			<Hint keys="^c" action="quit" />
		</div>
	);
}

/** A keyboard shortcut: its keys in a `kbd`, then what they do. */
function Hint({ keys, action }: { keys: string; action: string }) {
	return (
		<span class="hint">
			<kbd>{keys}</kbd>
			<span class="subtle">{action}</span>
		</span>
	);
}
