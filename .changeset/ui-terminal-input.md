---
'@clack/ui': minor
---

Read keyboard input from `createUI`'s `input` stream while `main()` runs. Keys are parsed with `@bomb.sh/tty` and dispatched as trusted `keydown`/`keyup` events to the focused element, so Tab navigation and text editing now work from a real terminal. A TTY is put into raw mode and restored afterwards. An unhandled Ctrl+C ends `main()`; call `preventDefault()` on its `keydown` to keep running.
