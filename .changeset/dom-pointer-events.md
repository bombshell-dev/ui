---
'@clack/ui': minor
---

Add `UIEvent`, `MouseEvent`, `PointerEvent` and `WheelEvent`. `createNativeDispatch(document, { elementFromPoint })` now also takes native pointer and wheel events, and delivers pointer events, compatibility mouse events, boundary events, `click` and `auxclick` to the element under the pointer, focusing it on press.
