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
   font. */
input, textarea, select { font-weight: normal; }
/* Text fields paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. Filled controls lay a translucent state layer over the terminal's background, white on
   dark and black on light, and a stronger one on hover and focus. */
input { background-color: rgb(255 255 255 / 0.08); padding-left: 1px; padding-right: 1px; }
/* Checkboxes and radio buttons paint only their mark, which takes the accent color when checked. */
input:is([type=checkbox i], [type=radio i]) { background-color: transparent; padding-left: 0px; padding-right: 0px; }
/* Disabled checkboxes and radio buttons fade, checked or not. */
input:is([type=checkbox i], [type=radio i]):disabled { color: -ansi-bright-black; accent-color: -ansi-bright-black; }

/* Drop-downs paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. */
select { background-color: rgb(255 255 255 / 0.08); padding-left: 1px; padding-right: 1px; }
/* Disabled fields and drop-downs fade their text, as disabled buttons do. */
:is(input, textarea, select):disabled { color: -ansi-bright-black; }

/* Text areas paint as filled cells with a cell of padding on each side rather than a bordered box. Their
   text wraps at the content box, which can't clip sideways without stopping the wrap, so a word wider
   than the box stops at the text area's own edge instead. */
textarea { background-color: rgb(255 255 255 / 0.08); padding-left: 1px; padding-right: 1px; overflow-x: clip; }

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

/* Filled controls take a stronger layer on hover and focus. They keep their own text color, which a palette
   color such as -ansi-bright-white would replace. A drop-down doesn't take typed text, so it only shows focus
   from the keyboard; :enabled gives its rule the hover rule's specificity, so focus wins while hovered. */
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):where(:enabled):hover {
	background-color: rgb(255 255 255 / 0.16);
}
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea):focus,
select:enabled:focus-visible {
	background-color: rgb(255 255 255 / 0.2);
}
@media (prefers-color-scheme: light) {
	:is(input, textarea, select) { background-color: rgb(0 0 0 / 0.08); }
	:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):where(:enabled):hover {
		background-color: rgb(0 0 0 / 0.16);
	}
	:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea):focus,
	select:enabled:focus-visible {
		background-color: rgb(0 0 0 / 0.2);
	}
}

/* Buttons brighten their accent on hover, and turn white while focus is indicated. Both stay palette colors,
   as the accent is, so the text keeps AccentColorText. */
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):where(:enabled):hover {
	background-color: -ansi-bright-cyan;
}
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):focus-visible {
	background-color: -ansi-white;
	color: -ansi-black;
}
/* A checkbox or radio button showing focus takes the same white fill, with its mark in black, checked or not. */
input:is([type=checkbox i], [type=radio i]):focus-visible {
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

/**
 * Opaque fills for filled controls where the terminal can't blend a translucent one: without truecolor or a
 * reported background, tty paints a fill under half opacity as nothing. It follows the built-in sheet, so its rules
 * win over the state layers with the same selectors.
 */
export const opaqueFills = /* css */ `
/* Each state is a lighter gray, with dark text that the dimmed placeholder stays legible in. */
:is(input, textarea, select) { background-color: -ansi-bright-black; }
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select) {
	color: -ansi-black;
}
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):where(:enabled):hover {
	background-color: -ansi-white;
}
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea):focus,
select:enabled:focus-visible {
	background-color: -ansi-bright-white;
}
/* Disabled text fades toward the fill. */
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):disabled {
	color: -ansi-white;
}
`;
