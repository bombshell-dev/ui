---
'@clack/ui': patch
---

An element whose style changes while a `display: none` ancestor hides it now lays out with its new style once the ancestor shows, instead of the style it had before it was hidden.
