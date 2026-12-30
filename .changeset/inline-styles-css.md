---
"@clack/ui": minor
---

`element.style` now parses and serializes through `@bomb.sh/css`, so it takes every property and value css understands, shorthands included, and has an accessor for each property under its dashed and camel-cased names. Setting one property no longer drops the inline declarations ui used to ignore, such as `outline` or `margin`, and changes through `element.style` are written back to the `style` attribute, as in browsers. Values serialize as browsers do, so `rgb(0 0 255)` reads back as `rgb(0, 0, 255)`
