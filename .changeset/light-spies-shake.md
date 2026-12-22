---
"@clack/ui": minor
---

Adds `ui.window` and `ui.applyShims(target)`, so frameworks that read browser globals, such as React, Vue, Solid, Svelte and Ember, can render into a UI. Import the framework after applying the shims:

```ts
const ui = await createUI(options);
using _ = ui.applyShims(globalThis);
const { mount } = await import('./app.ts');
```

The window also has `getSelection()` and an empty `customElements` registry.
