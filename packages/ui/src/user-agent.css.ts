/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',

	// Browsers' own UA stylesheets give links a pointer.
	'a:any-link': 'cursor: pointer',

	// Text fields paint as filled cells with a cell of padding on each side rather than a
	// bordered box, so they stay one row tall.
	input: 'background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px',

	// Text areas paint as filled cells with a cell of padding on each side rather than a
	// bordered box.
	textarea: 'background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px',

	// Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251.
	button: 'cursor: pointer',
	select: 'cursor: pointer',
	option: 'cursor: pointer',
	'input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i])':
		'cursor: pointer',
	'input:disabled': 'cursor: not-allowed',
	'textarea:disabled': 'cursor: not-allowed',
	'select:disabled': 'cursor: not-allowed',
	'button:disabled': 'cursor: not-allowed',

	// Filled controls brighten their text on hover and take the accent fill when focused.
	'input:not([type=checkbox i], [type=radio i]):hover': 'color: -ansi-bright-white',
	'textarea:hover': 'color: -ansi-bright-white',
	'select:hover': 'color: -ansi-bright-white',
	'button:hover': 'color: -ansi-bright-white',
	'input:not([type=checkbox i], [type=radio i]):focus':
		'background-color: AccentColor; color: AccentColorText',
	'textarea:focus': 'background-color: AccentColor; color: AccentColorText',
	'select:focus': 'background-color: AccentColor; color: AccentColorText',
	'button:focus': 'background-color: AccentColor; color: AccentColorText',
};
