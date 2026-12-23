/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',

	// Browsers' own UA stylesheets underline links and give them a pointer.
	'a:any-link': 'cursor: pointer; text-decoration: underline',
	u: 'text-decoration: underline',
	ins: 'text-decoration: underline',
	s: 'text-decoration: line-through',
	strike: 'text-decoration: line-through',
	del: 'text-decoration: line-through',

	// A keycap: a filled label with a dim line below and to the right. It sets its own
	// text color, so it stays legible on light and dark terminals.
	kbd: 'color: #eee; background-color: #444; padding-left: 1px; border-style: solid; border-color: #949494; border-top-width: 0px; border-right-width: thin; border-bottom-width: thin; border-left-width: 0px',

	// Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251.
	// Buttons paint as a filled row rather than a bordered box, so they stay one row tall.
	button:
		'cursor: pointer; background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px',
	select: 'cursor: pointer',
	option: 'cursor: pointer',
	'input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i])':
		'cursor: pointer',
	'input:disabled': 'cursor: not-allowed',
	'textarea:disabled': 'cursor: not-allowed',
	'select:disabled': 'cursor: not-allowed',
	'button:disabled': 'cursor: not-allowed',
};
