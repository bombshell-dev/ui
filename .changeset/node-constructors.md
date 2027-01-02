---
'@clack/ui': patch
---

Fixes `new Text()`, `new Comment()` and `new DocumentFragment()` from scripts: their data now defaults to an empty string, and their node document is the current window's document, as the DOM standard says. They used to take the data as the node document, which broke styles for any document they were inserted into.
