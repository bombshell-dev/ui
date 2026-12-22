/** The built-in stylesheet. Rules apply in source order, before inline styles. Every selector must start with a tag name. */
export const stylesheet: Record<string, string> = {
	span: 'display: inline',

	// Browsers' own UA stylesheets color and underline links and give them a pointer. ui keeps no
	// history, so no link is :visited.
	'a:any-link': 'color: -ansi-blue; cursor: pointer; text-decoration: underline',
	u: 'text-decoration: underline',
	ins: 'text-decoration: underline',
	s: 'text-decoration: line-through',
	strike: 'text-decoration: line-through',
	del: 'text-decoration: line-through',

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
};
