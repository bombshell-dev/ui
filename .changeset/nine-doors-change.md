---
"@clack/ui": minor
---

Adds a focus ring to the user agent stylesheet: `:focus-visible` draws `outline: auto`, which tty draws as thin lines inside the focused box's edge cells in its accent, replacing the inverted focus fill

Pages can turn it off with `outline-style: none`, now also settable on `element.style`. Checkboxes and radio buttons, one cell wide, show focus with a focus layer and an accent underline instead
