---
"@clack/ui": minor
---

Adds `@clack/ui/loader`, a Node loader that imports CSS module scripts as browsers do. Loaded with `node --import @clack/ui/loader app.js`, it makes `import sheet from "./app.css" with { type: "css" }` give a `CSSStyleSheet` that documents can adopt. `@clack/ui/loader/dev` also reloads those sheets in place when their files change, so styles update without restarting the app
