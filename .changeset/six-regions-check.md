---
"@clack/ui": patch
---

Fixes the default button hover color on terminals that report their palette: `-ansi-*` colors in `color-mix()`, the UA accent among them, mix the terminal's own colors instead of xterm's
