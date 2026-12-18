---
'@clack/ui': minor
---

Add `UIEvent`, `MouseEvent`, `PointerEvent` and `WheelEvent`, and dispatch terminal mouse input to the element under the pointer. `createUI` turns on mouse tracking, unless `mouse: false` is passed, and hit-tests each report against the boxes of the last rendered frame. `createNativeDispatch(document, { elementFromPoint })` takes native pointer and wheel events and delivers pointer events, compatibility mouse events, boundary events, `click` and `auxclick`, focusing the nearest focusable ancestor on press.
