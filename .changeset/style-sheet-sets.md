---
"@clack/ui": minor
---

Titled `<style>` elements now form style sheet sets, as in browsers. The first titled sheet a document adds picks its preferred set, and sheets with another title start disabled until `disabled` is cleared. A sheet's `title` is null when it has none, and `HTMLElement.title` reflects the attribute.
