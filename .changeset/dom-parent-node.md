---
'@clack/ui': minor
---

Add a shared `ParentNode` mixin for `Document`, `Element`, and `DocumentFragment`, with selector queries, `append()`, and element-child accessors. `children` now returns a cached, live `HTMLCollection`; use `Array.from(children)` when array methods are needed.
