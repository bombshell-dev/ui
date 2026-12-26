---
"@clack/ui": minor
---

Adds a `probe` option to `createUI()`. `'swap'`, the default, paints at once and paints again once the terminal has answered a probe (one repaint for all of its replies), so theme colors, translucent fills and color depth that resolve after the first frame show without waiting for another change. `'block'` holds the first frame until the terminal has answered the probe, for at most 200 milliseconds
