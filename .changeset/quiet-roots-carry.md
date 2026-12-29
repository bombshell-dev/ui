---
'@clack/ui': patch
---

Reads inherited `accent-color` and `font-weight` from `@bomb.sh/css`, which resolves them into each element's own style, instead of carrying them down the tree in layout. The UA accent reaches css through `systemColors`, so `AccentColor` and `AccentColorText` resolve there rather than in layout
