---
'@clack/ui': minor
---

Computes element styles with `@bomb.sh/css`. The built-in stylesheet is now real CSS, and inline styles, inheritance, and the cascade follow CSS. Border widths now accept `medium` and `thick`. A `1px` or `thin` border draws as a thin line inside the edge cells, and wider borders, including the default `medium`, draw whole cells. To keep a full-cell border, use `medium` instead of `1px`.
