---
'@clack/ui': minor
---

Adds `CSSStyleSheet` and `document.adoptedStyleSheets`. A constructed sheet's `replaceSync()` and `replace()` restyle every document that adopted it, and `adoptedStyleSheets` can be assigned or changed in place. Rules can't be read or edited one at a time yet.
