---
'@clack/ui': patch
---

Reads inherited `accent-color`, `font-weight` and propagated text decorations from `@bomb.sh/css`, which resolves them into each element's own style, instead of carrying them down the tree in layout. The UA accent reaches css through `systemColors`, so `AccentColor` and `AccentColorText` resolve there rather than in layout. A `currentcolor` underline now takes the color of the box that sets it, and form controls are inline-blocks in the UA stylesheet, so ancestors' decorations stop at them, as in browsers
