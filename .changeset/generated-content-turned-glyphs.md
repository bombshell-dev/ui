---
'@clack/ui': minor
---

Draws `::before` and `::after` content, and turns glyphs by CSS transforms.

- An element's `::before` and `::after` draw the strings of their `content`, up to any alternative text after `/`, around its children. An inline one joins the element's text in its own color; any other display opens a box of its own. Form controls draw none, as they paint their own parts.
- A box that isn't inline and holds a single glyph, such as `::before { content: '◐'; display: inline-block }`, draws that glyph turned, flipped or mirrored by its `transform`, `rotate` and `scale`, snapped to the nearest form a terminal has: half circles, quadrant circles and squares, arcs, triangles, arrows, and `| / - \` lines. So `@keyframes spin { to { transform: rotate(360deg) } }` spins a spinner. As in browsers, an inline box takes no transform. Translations and other boxes don't move or turn yet.
