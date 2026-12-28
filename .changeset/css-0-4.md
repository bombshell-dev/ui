---
"@clack/ui": patch
---

Updates `@bomb.sh/css` to 0.4.1, which resolves `light-dark()` against the color scheme and `currentcolor` inside color functions, so `color-mix()` of a palette color or in another color space now paints a color. Buttons now take their fill from `accent-color`, where before they were always cyan
