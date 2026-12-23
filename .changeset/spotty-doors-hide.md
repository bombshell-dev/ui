---
"@clack/ui": patch
---

Fixes whitespace-only text between elements taking up cells in the layout. This also drops a lone space between elements, such as `{' '}` in JSX, so `<b>Name:</b> <i>Paul</i>` lays out as "Name:Paul". Use `&nbsp;` (`\u00a0`) where the space should stay.
