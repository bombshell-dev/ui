/** The built-in stylesheet, in the user-agent origin of every document's cascade. */
export const stylesheet = /* css */ `
/* Every box lays out as a flex row in the terminal, except inline elements. */
* { display: flex; }
span { display: inline; }
head, title, script, style, template { display: none; }

/* A closed details shows only its summary. */
details { flex-direction: column; }
details:not([open]) > :not(summary:first-of-type) { display: none; }

/* Browsers' own UA stylesheets underline links and give them a pointer. */
a:any-link { cursor: pointer; text-decoration: underline; }
u, ins { text-decoration: underline; }
s, strike, del { text-decoration: line-through; }

/* A keycap: a filled label with a dim line below and to the right. Its fill is a state layer a little stronger
   than a text field's, over whatever is behind it, so it keeps the terminal's text color and stays legible
   on any theme. The line is that color, translucent, so it dims against the fill. */
kbd {
	background-color: light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.12));
	padding-left: 1px;
	border-style: solid;
	border-color: color-mix(in srgb, currentcolor 47%, transparent);
	border-width: 0 thin thin 0;
}

/* Form controls take the user agent's font weight rather than their parent's, as browsers give them their own
   font. */
input, textarea, select { font-weight: normal; }
/* Text fields paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. Filled controls lay a translucent state layer over the terminal's background, black in a
   light scheme and white in a dark one, and a stronger one on hover and focus. */
input { background-color: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08)); padding-left: 1px; padding-right: 1px; }
/* Checkboxes and radio buttons paint only their mark, which takes the accent color when checked. */
input:is([type=checkbox i], [type=radio i]) { background-color: transparent; padding-left: 0px; padding-right: 0px; }
/* Disabled checkboxes and radio buttons fade, checked or not, to the ink of disabled text. */
input:is([type=checkbox i], [type=radio i]):disabled {
	color: light-dark(rgb(0 0 0 / 0.4), rgb(255 255 255 / 0.4));
	accent-color: light-dark(rgb(0 0 0 / 0.4), rgb(255 255 255 / 0.4));
}

/* Drop-downs paint as filled cells with a cell of padding on each side rather than a bordered box, so they
   stay one row tall. */
select { background-color: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08)); padding-left: 1px; padding-right: 1px; }
/* Disabled fields and drop-downs fade their text, as disabled buttons do. The ink is translucent black or white
   over the fill rather than the palette's bright black, which some themes make their background's color and
   others nearly their text's, so it fades by the same amount on every theme. */
:is(input, textarea, select):disabled { color: light-dark(rgb(0 0 0 / 0.4), rgb(255 255 255 / 0.4)); }

/* Text areas paint as filled cells with a cell of padding on each side rather than a bordered box. Their
   text wraps at the content box, which can't clip sideways without stopping the wrap, so a word wider
   than the box stops at the text area's own edge instead. */
textarea { background-color: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08)); padding-left: 1px; padding-right: 1px; overflow-x: clip; }

/* Placeholders take a translucent ink over the field rather than the terminal's faint text, whose strength each
   terminal sets: at Ghostty's default half opacity it falls under 3:1 on most light themes. Half ink keeps 3:1 on
   nearly every theme and still reads lighter than typed text. */
::placeholder { color: light-dark(rgb(0 0 0 / 0.5), rgb(255 255 255 / 0.5)); }

/* Hidden inputs aren't rendered. */
input[type=hidden i] { display: none; }

/* Buttons paint as a row filled with the accent rather than a bordered box, so they stay one row tall. */
button, input:is([type=submit i], [type=reset i], [type=button i]) {
	background-color: AccentColor;
	color: AccentColorText;
	padding-left: 1px;
	padding-right: 1px;
}
/* Disabled buttons lose the accent and fade like a disabled field, as browsers fade them. */
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):disabled {
	background-color: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08));
	color: light-dark(rgb(0 0 0 / 0.4), rgb(255 255 255 / 0.4));
}

/* Filled controls take a stronger layer on hover and focus. They keep their own text color, which a palette
   color such as -ansi-bright-white would replace. A drop-down doesn't take typed text, so it only shows focus
   from the keyboard; :enabled gives its rule the hover rule's specificity, so focus wins while hovered. */
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea, select):where(:enabled):hover {
	background-color: light-dark(rgb(0 0 0 / 0.16), rgb(255 255 255 / 0.16));
}
:is(input:not([type=checkbox i], [type=radio i], [type=submit i], [type=reset i], [type=button i]), textarea):focus,
select:enabled:focus-visible {
	background-color: light-dark(rgb(0 0 0 / 0.2), rgb(255 255 255 / 0.2));
}

/* Buttons mix their accent away from the terminal's background on hover, whatever the accent: lighter on a dark
   theme and darker on a light one, so the background-colored text drawn on the UA accent gains contrast rather
   than losing it. */
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):where(:enabled):hover {
	background-color: color-mix(in srgb, AccentColor 70%, light-dark(black, white));
}

/* Focus shows as browsers show it, a focus ring: \`outline: auto\` draws lines inside the edge cells of the focused
   box, in its accent, so it covers nothing sitting flush around it. A button's ring takes the color of the text on
   its accent fill, which the accent itself would vanish into. */
:focus-visible { outline: auto; }
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):focus-visible { outline-color: AccentColorText; }
/* A checkbox or radio button is one cell, too narrow for a ring's sides, which would cover its mark. It takes a text
   field's focus layer instead, with the ring's bottom line under its mark. */
input:is([type=checkbox i], [type=radio i]):focus-visible {
	outline: none;
	background-color: light-dark(rgb(0 0 0 / 0.2), rgb(255 255 255 / 0.2));
	text-decoration: underline AccentColor;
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
 * Opaque fills for filled controls and keycaps where the terminal can't blend a translucent one: without truecolor or a reported
 * background, tty paints a fill under half opacity as nothing. It follows the built-in sheet, so its rules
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
input:is([type=checkbox i], [type=radio i]):disabled { color: -ansi-bright-black; accent-color: -ansi-bright-black; }
:is(button, input:is([type=submit i], [type=reset i], [type=button i])):disabled {
	background-color: -ansi-bright-black;
	color: -ansi-black;
}
input:is([type=checkbox i], [type=radio i]):focus-visible { background-color: -ansi-white; color: -ansi-black; }
/* Placeholders take the terminal's faint text, which needs no background to blend over. */
::placeholder { color: inherit; opacity: 0.5; }
/* A keycap keeps a fixed dark fill with light text, legible on light and dark terminals. */
kbd { color: #eee; background-color: #444; }
`;
