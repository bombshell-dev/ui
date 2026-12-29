---
"@clack/ui": minor
---

Adds TypeScript, TSX and JSX to `@clack/ui/loader`. `node --import @clack/ui/loader app.tsx` runs `.ts`, `.mts`, `.cts`, `.tsx` and `.jsx` files, including `enum` and other syntax Node's type stripping refuses, and writes JSX for the runtime that `tsconfig.json` or `package.json` names
