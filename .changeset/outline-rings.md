---
'@clack/ui': minor
---

Draws CSS `outline` as a ring of box lines around an element's border box, `outline-offset` cells out, or in when negative. The ring takes no space and overlaps what is around the element, as outlines do in browsers, and an ancestor's `overflow` clips it. Its width scales to cells as a border's does, but any visible outline is at least one cell wide, every style draws solid lines, and its corners follow `border-radius`. Inline elements, which lay out as text, don't draw outlines yet.
