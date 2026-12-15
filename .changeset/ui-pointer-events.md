---
'@clack/ui': minor
---

Add `MouseEvent`, `PointerEvent`, and `WheelEvent`, and dispatch terminal mouse input as trusted events. `createUI` turns on mouse tracking. Each report is hit-tested against the boxes of the last rendered frame, and dispatched as pointer events followed by compatibility mouse events: down, up, move, over/out, enter/leave, `click` or `auxclick`, and `wheel`. Mousedown focuses the nearest focusable ancestor.
