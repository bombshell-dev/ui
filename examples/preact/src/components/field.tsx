import type { ComponentChildren } from 'preact';

/**
 * A row with a label in the left gutter and its controls on the keyline. The label is a `<label for>`, so clicking
 * it focuses and clicks its control. app.css gives labels one width, so every control starts on the same column, and
 * styles the label from the row: bold while the row is hovered, and in the accent while a control in it has focus.
 */
export function Field({
	label,
	for: control,
	children,
}: {
	label: string;
	/** The id of the control the label names. */
	for: string;
	children: ComponentChildren;
}) {
	return (
		<div class="field">
			<label class="label" for={control}>
				{label}
			</label>
			{children}
		</div>
	);
}
