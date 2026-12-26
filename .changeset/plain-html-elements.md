---
'@clack/ui': patch
---

Fixes elements without an interface of their own, such as `kbd`, `code`, and `section`, being created as `HTMLUnknownElement`. They are now plain `HTMLElement`s, as are elements with a valid custom element name.
