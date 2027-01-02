---
'@clack/ui': patch
---

Form selectors now follow a control's live state. `:placeholder-shown`, `:valid` and `:invalid`, and `:in-range` and `:out-of-range` read a text field's or text area's current value, typed or set by script, instead of only its `value` attribute or text. `:indeterminate` now matches a checkbox whose `indeterminate` property is set.
