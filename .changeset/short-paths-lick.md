---
"@clack/ui": patch
---

Fixes React's `onChange` never firing for checkboxes and radio buttons: a click no longer changes `checked` through the property React wraps to see what changed
