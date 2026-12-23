/** How a form control paints in one state. An empty value leaves the property as it was. */
interface ControlState {
	color: string;
	background: string;
}

/**
 * Shared fills and text colors for filled form controls, by state. Each state is a lighter gray,
 * like Material's state layers (white at 0.08, 0.16 and 0.2) over a dark background, mixed opaque
 * because released tty drops alpha from fills. Text keeps the control's own color: a palette color
 * there, such as `-ansi-bright-white`, can't be mixed, and would drop the placeholder to the
 * palette's gray.
 */
const form = {
	rest: { color: '', background: 'rgb(48 48 48)' },
	hover: { color: '', background: 'rgb(66 66 66)' },
	active: { color: '', background: '' },
	focus: { color: '', background: 'rgb(75 75 75)' },
} satisfies Record<string, ControlState>;

/** The declarations for a control state, followed by any others, skipping empty values. */
function paint(state: ControlState, ...declarations: string[]): string {
	return [
		state.color && `color: ${state.color}`,
		state.background && `background-color: ${state.background}`,
		...declarations,
	]
		.filter(Boolean)
		.join('; ');
}

/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',
	// Block boxes. ui lays them out as columns with anonymous line boxes for inline content.
	html: 'display: block',
	body: 'display: block',
	div: 'display: block',
	section: 'display: block',
	header: 'display: block',
	footer: 'display: block',
	main: 'display: block',
	nav: 'display: block',
	article: 'display: block',
	aside: 'display: block',
	ul: 'display: block',
	ol: 'display: block',
	li: 'display: block',
	p: 'display: block',
	h1: 'display: block',
	h2: 'display: block',
	h3: 'display: block',
	h4: 'display: block',
	h5: 'display: block',
	h6: 'display: block',
	form: 'display: block',
	fieldset: 'display: block',
	// Phrasing elements are inline.
	a: 'display: inline',
	b: 'display: inline',
	strong: 'display: inline',
	i: 'display: inline',
	em: 'display: inline',
	code: 'display: inline',
	small: 'display: inline',
	label: 'display: inline',
	abbr: 'display: inline',
	kbd: 'display: inline',
	sub: 'display: inline',
	sup: 'display: inline',

	// Browsers' own UA stylesheets underline links and give them a pointer.
	'a:any-link': 'cursor: pointer; text-decoration: underline',
	u: 'text-decoration: underline',
	ins: 'text-decoration: underline',
	s: 'text-decoration: line-through',
	strike: 'text-decoration: line-through',
	del: 'text-decoration: line-through',

	// Text fields paint as filled cells with a cell of padding on each side rather than a
	// bordered box, so they stay one row tall.
	input: paint(form.rest, 'padding-left: 1ch', 'padding-right: 1ch', 'border-radius: 1px'),
	// Checkboxes and radio buttons paint only their mark, which takes the accent color when checked.
	'input[type=checkbox i]': 'background-color: transparent; padding-left: 0px; padding-right: 0px',
	'input[type=radio i]': 'background-color: transparent; padding-left: 0px; padding-right: 0px',

	// Text areas paint as filled cells with a cell of padding on each side rather than a
	// bordered box.
	textarea: paint(form.rest, 'padding-left: 1ch', 'padding-right: 1ch'),

	// Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251.
	// Buttons paint as a row filled with the accent rather than a bordered box, so they stay
	// one row tall.
	button:
		'cursor: pointer; background-color: AccentColor; color: AccentColorText; padding-left: 1ch; padding-right: 1ch',
	// Drop-downs paint as filled cells with a cell of padding on each side rather than a
	// bordered box, so they stay one row tall.
	select: paint(form.rest, 'cursor: pointer', 'padding-left: 1ch', 'padding-right: 1ch'),
	option: 'cursor: pointer',
	'input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i])':
		'cursor: pointer',
	// Text fields show a text cursor; a missing or unknown type is a text field.
	// A selector rather than a bare `textarea` key, so it can't collide with other textarea rules.
	'textarea:not(:disabled)': 'cursor: text',
	'input:not([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i], [type=file i], [type=range i], [type=hidden i])':
		'cursor: text',
	'input:disabled': 'cursor: not-allowed',
	'textarea:disabled': 'cursor: not-allowed',
	'select:disabled': 'cursor: not-allowed',
	'button:disabled': 'cursor: not-allowed',

	// Preview only: fills are translucent, and tty composites them over the terminal's
	// background. Filled controls take the shared hover and focus states.
	'input:not([type=checkbox i], [type=radio i]):hover': paint(form.hover),
	'textarea:hover': paint(form.hover),
	'select:hover': paint(form.hover),
	'input:not([type=checkbox i], [type=radio i]):focus': paint(form.focus),
	'textarea:focus': paint(form.focus),
	// Controls that don't take typed text only indicate focus from the keyboard.
	'select:focus-visible': paint(form.focus),
	// Buttons brighten their accent on hover, and turn white while focus is indicated. Both stay palette
	// colors, as the accent is, so the text keeps AccentColorText.
	'button:hover': 'background-color: -ansi-bright-cyan',
	'button:focus-visible': 'background-color: -ansi-white; color: -ansi-black',
};
