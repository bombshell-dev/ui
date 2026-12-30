---
'@clack/ui': minor
---

Updates `@bomb.sh/tty` to 0.16.0. Text fields scroll their value sideways to keep the caret in view, so typing past a field's width no longer runs the caret out of sight. On terminals that report their palette, `-ansi-*` colors, in `color-mix()` and the default button hover among them, now use the terminal's own colors instead of xterm's. A switch between dark and light probes the terminal's colors again, so colors follow a theme that changes with it
