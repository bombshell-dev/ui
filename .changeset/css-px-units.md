---
"@clack/ui": minor
---

**Breaking:** CSS lengths now count 8px to a column and 16px to a row, as bombshell-dev/tty#201 proposes, instead of one cell per px. `1ch` is a column, and `1lh`, `1em` and `1rem` are a row (the user agent stylesheet sets `line-height: 1`), so `padding: 1px` now rounds to nothing: write `padding: 1lh 1ch` for a cell on every side. Padding and gap round to whole cells, with half a cell rounding down, while `width` and `height` and their bounds keep fractions of a cell. Borders don't change: `thin` or `1px` draws a line in the edge cells, and anything wider takes a cell.

The viewport is the terminal's size in px, so `width` and `height` media queries, viewport units such as `50vw`, and the new `window.innerWidth` and `window.innerHeight` follow it, and `window` fires `resize` when it changes. Pointer events report `clientX`, `clientY`, `screenX` and `screenY` in px at the centre of the cell, and `outline-offset` and `border-radius` read px too
