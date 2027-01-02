---
"@clack/ui": minor
---

Style sheets now expose their rules. `sheet.cssRules` reads a sheet's text into `CSSStyleRule`, `CSSMediaRule`, `CSSKeyframesRule` and the other CSSOM rule interfaces, and `insertRule()`, `deleteRule()`, `selectorText`, a rule's `style` and the grouping rules' own `insertRule()` change what applies. CSS-in-JS libraries that insert rules rather than text, such as Emotion and styled-components in production, now style their components. Changes to a sheet compile once before the next style read, and selector queries no longer wait for them.
