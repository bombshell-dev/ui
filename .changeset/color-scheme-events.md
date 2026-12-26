---
'@clack/ui': minor
---

Adds `window.matchMedia()`, with `MediaQueryList` and `MediaQueryListEvent`. `createUI` subscribes to the terminal's color scheme notices (mode 2031), so `(prefers-color-scheme: dark)` follows the terminal and fires `change` when it switches between dark and light. A terminal that names no scheme but reports its background counts as dark when that background is. The css engine's copy of each document gets the same scheme, for `@media (prefers-color-scheme)`, `color-scheme` and `light-dark()` once styles are computed there.
