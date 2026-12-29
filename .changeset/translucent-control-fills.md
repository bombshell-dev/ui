---
"@clack/ui": patch
---

Paints text fields, text areas and drop-downs with translucent state layers (white on a dark terminal, black on a light one) that strengthen on hover and focus, wherever the terminal supports truecolor and reports its background and text colors. Other terminals keep opaque fills, which now lighten on hover and focus with dark text. Buttons mix their accent away from the terminal's background on hover, and buttons, drop-downs, checkboxes and radio buttons show their focus fill only when focus is indicated, not after a click.
