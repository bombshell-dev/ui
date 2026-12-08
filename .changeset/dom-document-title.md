---
'@clack/ui': minor
---

Adds `Document.title` and `HTMLTitleElement.text`, and reflects the document title in the terminal window title.

`createUI()` saves the terminal's own title on start and restores it on exit, or whenever `document.title` becomes empty. `<head>` and `<title>` content no longer renders on screen.
