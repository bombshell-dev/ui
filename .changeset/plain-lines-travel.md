---
'@clack/ui': patch
---

Reads propagated text decorations from `@bomb.sh/css` instead of carrying them down the tree in layout. A `currentcolor` underline now takes the color of the box that sets it, as in browsers, and form controls are inline-blocks in the UA stylesheet, so ancestors' decorations stop at them.
