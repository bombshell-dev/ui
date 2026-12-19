---
'@clack/ui': minor
---

Add `HTMLTextAreaElement` `value`, `defaultValue`, `textLength`, and `type`. `defaultValue` is the child text content, and `value` follows it until it is set, which sets the dirty value flag. `value` normalizes CRLF and CR to LF.
