---
'@clack/ui': patch
---

Fixes nodes moved into another document keeping their old `ownerDocument`. Inserting a node from another document now adopts it and its descendants, so later changes render in the new document. `innerHTML` now parses into a separate document and adopts the result on insert.
