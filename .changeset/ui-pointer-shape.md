---
'@clack/ui': minor
---

Show CSS `cursor` values as the terminal's pointer shape. `createUI` passes the pointer position to each render and repaints when the pointer moves to a new cell, so the shape follows the box under the pointer. It only does this when the terminal reports OSC 22 pointer shape support. Ending the UI restores the default shape.
