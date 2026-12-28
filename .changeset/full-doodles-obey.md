---
"@clack/ui": minor
---

Adds `@clack/ui/loader`, a Node loader for `@clack/ui` apps. Loaded with `node --import @clack/ui/loader app.tsx`, it runs TypeScript, TSX and JSX, writing JSX for the runtime that `tsconfig.json` or `package.json` names, and makes `import sheet from "./app.css" with { type: "css" }` give a `CSSStyleSheet` that documents can adopt, as in a browser. `@clack/ui/loader/dev` also reloads those sheets in place when their files change, so styles update without restarting the app
