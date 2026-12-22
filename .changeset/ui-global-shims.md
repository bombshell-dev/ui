---
'@clack/ui': minor
---

Give each UI a `window` (its document's `defaultView`) and add `ui.applyShims(target)`, a disposable that points `window`, `document`, `requestAnimationFrame` and the DOM interface objects at it so frameworks that read browser globals can render into a UI.
