# React example

The [Preact example](../preact)'s task list, rendered by [React](https://react.dev) into `@clack/ui`. React
runs unmodified, through `react-dom/client`: it gets a `div` from the UI's document and calls the same DOM
methods it calls in a browser. There is no adapter. Components are JSX, state lives in a `useReducer`, and
every style is in the Preact example's `app.css`, which this example shares: both render the same markup.

From the repository root:

```sh
pnpm install
pnpm build
pnpm --filter @examples/react start
```

`start` runs the app through `@clack/ui/loader`, which runs the TSX as is and imports `app.css` as a
CSS module script. `pnpm --filter @examples/react dev` uses `@clack/ui/loader/dev` instead, which
reloads the stylesheet in place whenever `app.css` changes.

React reads `window` and `document` as it loads, so `src/index.ts` points the globals at the UI with
`ui.applyShims(globalThis)` before it imports the app.

The app fills the terminal's alternate screen. Press Ctrl+C to quit and restore the previous
screen. The add button's icon is a [Nerd Font](https://www.nerdfonts.com) glyph (`nf-fa-plus`).

It exercises what the Preact example does; see [its README](../preact/README.md#what-it-exercises).
`src/app.test.ts` drives the same app through a test terminal, with the Preact example's tests.

## Known gaps

This example still works around a few things ui, tty and css don't do yet. These workarounds
shouldn't be copied.

| Workaround in this example | Why | Tracked in |
| --- | --- | --- |
| Log entries are removed from JS once their fade has run | There are no `animationend` events yet | [ui#289](https://github.com/bombshell-dev/ui/issues/289), which needs [css#38](https://github.com/bombshell-dev/css/issues/38) |
| Spans the pointer or a width applies to are `display: flex` | Inline text paints into its parent's box, so an inline span can't be a pointer target, takes no width and draws no outline | Untracked; related to [tty#154](https://github.com/bombshell-dev/tty/issues/154) (styled runs in one text op) |
| Radio buttons drawn as tabs and swatches hide their mark with `width: 0px` and an empty `::checkmark` | `appearance: none` has no effect yet | [ui#285](https://github.com/bombshell-dev/ui/issues/285) |
| The pointer readout pads its coordinates with spaces to right-align them | Layout doesn't align content within a box yet: `text-align` and `justify-content` have no effect | [ui#290](https://github.com/bombshell-dev/ui/issues/290); wrapped text needs [tty#242](https://github.com/bombshell-dev/tty/issues/242) |

These are in the defaults ui draws, not in the example's code:

| Gap | Tracked in |
| --- | --- |
| A mix of palette colors, such as a pressed button's fill, keeps the RGB it computed to when the terminal switches to another theme of the same scheme; only a dark/light switch refreshes it. Plain palette colors follow at once | [tty#238](https://github.com/bombshell-dev/tty/issues/238) |
