import type { ComponentChildren } from 'preact';

/** Labels are padded to one width, so every control starts on the same column (app.css's `.tasks`). */
const LABEL_WIDTH = 5;

/**
 * A row with a label in the left gutter and its controls on the keyline. app.css styles the label
 * from the row: bold while the row is hovered, and in the accent while a control in it has focus.
 */
export function Field({
	label,
	onLabelClick,
	children,
}: {
	label: string;
	/** Clicking the label usually focuses one of the controls, as `<label for>` would. */
	onLabelClick: () => void;
	children: ComponentChildren;
}) {
	return (
		<div class="field">
			<span class="label" onClick={onLabelClick}>
				{label.padEnd(LABEL_WIDTH)}
			</span>
			{children}
		</div>
	);
}
