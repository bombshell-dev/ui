---
'@clack/ui': minor
---

CSS `opacity` now paints. An element and everything in it draw with the alpha of their text, background, border and outline colors scaled by its opacity and its ancestors', and tty blends them over what is beneath. Once the terminal reports its colors, system colors such as `canvastext` fade too; until then, text in such a color draws faint. An opacity of 0 draws nothing but keeps the element's space.
