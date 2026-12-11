---
'@clack/ui': minor
---

Adds [`DOMParser`](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser) for `text/html`, which parses into a new document that nothing renders. The XML types throw `NotSupportedError`. Documents now report [`compatMode`](https://developer.mozilla.org/en-US/docs/Web/API/Document/compatMode), and `innerHTML` parses in its document's quirks mode.
