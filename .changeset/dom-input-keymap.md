---
'@clack/ui': minor
---

Add readline key bindings to focused text inputs: word motion and deletion
(Alt/Ctrl+Arrow, Ctrl+W, Alt+Backspace, Alt+D), line kills (Ctrl+U, Ctrl+K),
Ctrl+A/E/B/F/H/D, and Home/End, all extendable with Shift where they move.
Where these clash with browser defaults, the terminal binding wins. Typing a
character made of several code points, such as a skin-tone emoji or a flag,
now inserts it.
