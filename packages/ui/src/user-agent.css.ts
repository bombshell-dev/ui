/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',

	// Browsers' own UA stylesheets give links a pointer.
	'a:any-link': 'cursor: pointer',

	// Text fields paint as filled cells with a cell of padding on each side rather than a
	// bordered box, so they stay one row tall.
	input: 'background-color: rgb(128 128 128 / 0.25); padding-left: 1px; padding-right: 1px',
	// Checkboxes and radio buttons paint only their mark, which takes the accent color when checked.
	'input[type=checkbox i]': 'background-color: transparent; padding-left: 0px; padding-right: 0px',
	'input[type=radio i]': 'background-color: transparent; padding-left: 0px; padding-right: 0px',

	// Text areas paint as filled cells with a cell of padding on each side rather than a
	// bordered box.
	textarea: 'background-color: rgb(128 128 128 / 0.25); padding-left: 1px; padding-right: 1px',

	// Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251.
	// Buttons paint as a filled row rather than a bordered box, so they stay one row tall.
	button:
		'cursor: pointer; background-color: rgb(128 128 128 / 0.25); padding-left: 1px; padding-right: 1px',
	// Drop-downs paint as filled cells with a cell of padding on each side rather than a
	// bordered box, so they stay one row tall.
	select:
		'cursor: pointer; background-color: rgb(128 128 128 / 0.25); padding-left: 1px; padding-right: 1px',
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

	// Preview only: fills are a translucent gray that tty composites over the terminal's
	// background. Filled controls deepen the fill and brighten their text on hover and take the accent fill when focused.
	'input:not([type=checkbox i], [type=radio i]):hover':
		'color: -ansi-bright-white; background-color: rgb(128 128 128 / 0.4)',
	'textarea:hover': 'color: -ansi-bright-white; background-color: rgb(128 128 128 / 0.4)',
	'select:hover': 'color: -ansi-bright-white; background-color: rgb(128 128 128 / 0.4)',
	'button:hover': 'color: -ansi-bright-white; background-color: rgb(128 128 128 / 0.4)',
	'input:not([type=checkbox i], [type=radio i]):focus':
		'background-color: AccentColor; color: AccentColorText',
	'textarea:focus': 'background-color: AccentColor; color: AccentColorText',
	'select:focus': 'background-color: AccentColor; color: AccentColorText',
	'button:focus': 'background-color: AccentColor; color: AccentColorText',
};
