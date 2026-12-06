---
'@clack/ui': patch
---

Updates the `innerHTML` and `outerHTML` getters to serialize with `@bomb.sh/html` instead of parse5, which also serializes processing instructions and `template` elements instead of throwing
