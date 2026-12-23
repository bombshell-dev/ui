/** The built-in stylesheet, in the user-agent origin of every document's cascade. */
export const stylesheet = /* css */ `
/* Every box lays out as a flex row in the terminal, except inline elements. */
* { display: flex; }
span { display: inline; }
head, title, script, style, template { display: none; }

/* Browsers' own UA stylesheets underline links and give them a pointer. */
a:any-link { cursor: pointer; text-decoration: underline; }
u, ins { text-decoration: underline; }
s, strike, del { text-decoration: line-through; }

/* Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251. */
button, select, option { cursor: pointer; }
input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i]) {
	cursor: pointer;
}
:is(input, textarea, select, button):disabled { cursor: not-allowed; }
`;
