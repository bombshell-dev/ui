---
"@clack/ui": minor
---

Dispatch the terminal's own keyups instead of making them up. When the terminal supports the Kitty keyboard protocol, `main()` asks for event types, all keys as escape codes and associated text, and probes again to check which it honours. With all three, every keyup comes from the terminal and fires when the key is released; Shift+A still dispatches `A`, and modifiers such as Shift now dispatch their own keydown and keyup. Otherwise the request is withdrawn and a keyup follows each keydown as before. The request is popped before the terminal settings are restored.
