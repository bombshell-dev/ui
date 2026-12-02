---
'@clack/ui': patch
---

Route DOM mutation notifications through the owning document. Detached attributes no longer request renders, and attached attributes notify their owning element's document even when created by another document.
