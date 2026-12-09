---
'@clack/ui': minor
---

Adds [`Node.cloneNode`](https://developer.mozilla.org/en-US/docs/Web/API/Node/cloneNode), [`Document.importNode`](https://developer.mozilla.org/en-US/docs/Web/API/Document/importNode) and [`Document.adoptNode`](https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptNode). Cloning a template copies its contents. An HTML element's `tagName` is now uppercased only while it belongs to an HTML document, and `new Document()` no longer needs a notify callback.
