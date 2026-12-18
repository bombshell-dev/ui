---
'@clack/ui': minor
---

Render again when a terminal probe reply arrives, so theme colors and color depth that resolve after the first frame show up without waiting for another change. Add a `probe` option to `createUI`, after CSS `font-display`: `'swap'`, the default, paints at once, and `'block'` holds the first frame until the terminal reports its background color, for at most 200 milliseconds.
