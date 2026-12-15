---
'@clack/ui': minor
---

Adds [`DOMParser`](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser) for `text/html`, which parses into a new document that nothing renders. The XML types throw `NotSupportedError`. Documents now report [`contentType`](https://developer.mozilla.org/en-US/docs/Web/API/Document/contentType), and their [`location`](https://developer.mozilla.org/en-US/docs/Web/API/Document/location) is `null`.
