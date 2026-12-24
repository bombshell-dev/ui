---
'@clack/ui': patch
---

Updates `querySelector()`, `querySelectorAll()`, `matches()`, and the built-in stylesheet to match selectors with `@bomb.sh/css` instead of `css-select`. `:lang()` is not supported yet.

Requires Node.js `^22.19.0 || >=24.15.0`, the versions `@bomb.sh/css`'s WebAssembly engine runs on.
