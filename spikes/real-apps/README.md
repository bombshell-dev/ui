# Real apps on ui (spike)

Runs real browser apps, unmodified, in a ui document: the app's own `index.html` body goes into
`document.body`, then its own entry runs, bundled by esbuild with its stylesheets dropped. Each
test drives the app with terminal input and records what happened instead of failing.

```sh
./spikes/real-apps/fetch.sh      # clone the apps into .apps and install their dependencies
node spikes/real-apps/build.mjs  # bundle each entry into .bundles
npx vitest run --project unit spikes/real-apps  # reports land in .bundles/*.report.txt
```

Each app loads twice: bare, with only `ui.applyShims(globalThis)`, and with stubs (`harness.ts`)
for the browser globals ui lacks, which count their reads, so a run gets past the first crash.

| App | Source | Stack |
| --- | --- | --- |
| TodoMVC | tastejs/todomvc `examples/preact` | Preact 10, hooks, hash routing |
| TodoMVC | tastejs/todomvc `examples/react` | React 19, react-router 7 `HashRouter` |
| Calculator | ahfarmer/calculator | React 16 class components, `ReactDOM.render` |
| react-select | its README usage example (`local/`) | React 19, emotion CSS-in-JS |

## Findings (Dec 23)

What blocks these apps, roughly in order of how much it breaks:

1. **No stylesheets.** `<link>`, `<style>` and CSS imports do nothing and there is no
   `document.styleSheets` or `CSSStyleSheet`. emotion (react-select, and MUI, Chakra and others
   built on it) reads `document.styleSheets` on its first insert, which throws inside React's
   insertion effects and unmounts the whole tree. With a stub CSSOM the rules are still ignored,
   so visually hidden text shows: react-select's live region, TodoMVC's "Toggle All Input" label.
2. **Unstyled HTML doesn't stack.** `div`, `section`, `header`, `ul`, `li` and `p` lay out as a
   flex row, so an app with no CSS reads left to right on one line. A browser stacks those
   blocks. With 1, this is why every screen below is one wide row.
3. **`hidden` and `<noscript>` show.** The UA stylesheet has no `[hidden] { display: none }` and
   no `noscript { display: none }`, and elements have no `hidden` property. TodoMVC shows its empty
   footer ("0 items left!"); the calculator shows "You need to enable JavaScript to run this app."
4. **No activation behavior.** Clicking a checkbox doesn't toggle it or fire `input`/`change`
   (TodoMVC's toggle and toggle-all do nothing), clicking `<a href="#/active">` doesn't navigate,
   there is no `HTMLElement.prototype.click()`, and Enter or Space on a focused button doesn't
   click it (the calculator works by mouse only).
5. **No `dblclick`.** Two clicks on the same cell give two `click`s, each with `detail: 1`, and no
   `dblclick`, so TodoMVC's edit mode is unreachable by mouse. A synthetic `dblclick` works.
6. **Missing window globals.** Preact TodoMVC throws at load on a bare `addEventListener(...)`
   (a browser's global scope is the window, so its EventTarget methods are globals; `applyShims`
   doesn't install them). React TodoMVC throws at load in react-router on `window.history.state`.
   Also read: `location`, `getComputedStyle`, `navigator` (Node has its own).
7. **No layout geometry in the DOM.** react-select throws opening its menu on
   `getBoundingClientRect`, and reads `offsetHeight`. ui knows every box after a frame but doesn't
   expose them.
8. **`autofocus` isn't honored.** Preact sets the attribute and leaves focusing to the browser,
   so Preact TodoMVC's new-todo input starts unfocused. React calls `focus()` itself, so React
   TodoMVC starts focused.

What already works: Preact and React (16 and 19) render and reconcile keyed lists, typing into
controlled and uncontrolled inputs, Enter in `keydown`, `focus()` plus `setSelectionRange` on a
newly mounted input, Tab order, mouse clicks on buttons (12 + 3 = 15 in the calculator), the
filter re-render on a programmatic `hashchange`, and react-select's whole keyboard flow
(open, filter "van", Enter selects Vanilla) once 1, 6 and 7 are stubbed.
