---
"@clack/ui": patch
---

Fixes palette colors in color mixes, the default button hover among them, on terminals that report their palette: `-ansi-*` colors now mix the terminal's own colors instead of xterm's. A switch between dark and light probes the terminal's colors again, so they follow a theme that changes with it
