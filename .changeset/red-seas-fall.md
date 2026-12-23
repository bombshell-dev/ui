---
"@clack/ui": minor
---

Adds `MutationObserver` and the ChildNode and ParentNode methods `before()`, `after()`, `replaceWith()`, `prepend()`, `replaceChildren()` and `replaceChild()`, so frameworks that observe or reorder nodes can render into a UI. Setting an attribute to its current value now queues a mutation record, as the DOM spec requires.
