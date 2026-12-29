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

/* A keycap: a filled label with a dim line below and to the right. It sets its own text color, so it stays
   legible on light and dark terminals. The line is that color, translucent, so it dims against whatever fill
   is behind it. */
kbd {
	color: #eee;
	background-color: #444;
	padding-left: 1px;
	border-style: solid;
	border-color: color-mix(in srgb, currentcolor 47%, transparent);
	border-width: 0 thin thin 0;
}

/* Form controls take the user agent's font weight rather than their parent's, as browsers give them their own
   font. They are inline-blocks, as in browsers, so their ancestors' text decorations don't propagate into them;
   layout draws every box other than an inline one as a flex box anyway. */
input, textarea, select { display: inline-block; font-weight: normal; }
/* Text fields paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. */
input { background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px; }
/* Checkboxes and radio buttons paint only their mark, which takes the accent color when checked. */
input:is([type=checkbox i], [type=radio i]) { background-color: transparent; padding-left: 0px; padding-right: 0px; }
/* Disabled checkboxes and radio buttons fade, checked or not. */
input:is([type=checkbox i], [type=radio i]):disabled { color: -ansi-bright-black; accent-color: -ansi-bright-black; }

/* Drop-downs paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. */
select { background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px; }
/* Disabled fields and drop-downs fade their text, as disabled buttons do. */
:is(input, textarea, select):disabled { color: -ansi-black; }

/* Text areas paint as filled cells with a cell of padding on each side rather than a bordered box. Their
   text wraps at the content box, which can't clip sideways without stopping the wrap, so a word wider
   than the box stops at the text area's own edge instead. */
textarea { background-color: -ansi-bright-black; padding-left: 1px; padding-right: 1px; overflow-x: clip; }

/* Hidden inputs aren't rendered. */
input[type=hidden i] { display: none; }

/* Buttons paint as a row filled with the accent rather than a bordered box, so they stay one row tall. */
button, input:is([type=submit i], [type=reset i], [type=button i]) {
	background-color: AccentColor;
	color: AccentColorText;
	padding-left: 1px;
	padding-right: 1px;
}
/* Disabled buttons lose the accent, as browsers fade them. */
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):disabled {
	background-color: -ansi-bright-black;
}

/* Filled controls brighten their text on hover, unless disabled; focused controls take a white fill. */
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):where(:enabled):hover { color: -ansi-bright-white; }
:is(input:not([type=checkbox i], [type=radio i]), textarea, select, button):focus {
	background-color: -ansi-white;
	color: -ansi-black;
}
/* A focused checkbox or radio button takes the same white fill, with its mark in black, checked or not. */
input:is([type=checkbox i], [type=radio i]):focus {
	background-color: -ansi-white;
	color: -ansi-black;
	accent-color: -ansi-black;
}

/* Form control cursors from https://github.com/w3c/csswg-drafts/issues/14251. */
button, select, option { cursor: pointer; }
input:is([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i]) {
	cursor: pointer;
}
/* Text fields show a text cursor; an input with a missing or unknown type is a text field. */
textarea { cursor: text; }
input:not([type=checkbox i], [type=radio i], [type=button i], [type=submit i], [type=reset i], [type=color i], [type=image i], [type=file i], [type=range i], [type=hidden i], [type=date i], [type=month i], [type=week i], [type=time i], [type=datetime-local i]) {
	cursor: text;
}
:is(input, textarea, select, button):disabled { cursor: not-allowed; }
`;
