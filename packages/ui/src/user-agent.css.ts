/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',

	// Browsers' own UA stylesheets give links a pointer.
	'a:any-link': 'cursor: pointer',

	// Text fields paint as filled cells rather than a bordered box, so they stay one row tall.
	input: 'background-color: -ansi-bright-black',
	// Checkboxes paint only their mark, which turns cyan when checked.
	'input[type=checkbox i]': 'background-color: transparent',
	'input[type=checkbox i]:checked': 'color: -ansi-cyan',
	// Radio buttons paint only their mark, which turns cyan when checked.
	'input[type=radio i]': 'background-color: transparent',
	'input[type=radio i]:checked': 'color: -ansi-cyan',

	// Text areas paint as filled cells rather than a bordered box.
	textarea: 'background-color: -ansi-bright-black',

	// Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251.
	// Buttons paint as a filled row rather than a bordered box, so they stay one row tall.
	button:
		'cursor: pointer; background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px',
	// Drop-downs paint as filled cells rather than a bordered box, so they stay one row tall.
	select: 'cursor: pointer; background-color: -ansi-bright-black',
	option: 'cursor: pointer',
	'input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i])':
		'cursor: pointer',
	'input:disabled': 'cursor: not-allowed',
	'textarea:disabled': 'cursor: not-allowed',
	'select:disabled': 'cursor: not-allowed',
	'button:disabled': 'cursor: not-allowed',
};
