---
"@clack/ui": minor
---

`<style>` elements now apply. A connected style element's text becomes its `sheet`, which cascades in tree order before `document.adoptedStyleSheets` and is rebuilt when its text or `type` changes, so the styles Svelte injects by default and the ones Vite injects for Vue components take effect. The sheet honors the `media` attribute and `disabled`, style elements fire `load`, and `document.styleSheets` lists their sheets. Constructed sheets also take `media` and `disabled`. `Element.insertAdjacentElement()` and `insertAdjacentText()` are new too, since Vite inserts style elements with them.
