# Preact example

A small task list rendered by [Preact](https://preactjs.com) into `@clack/ui`. Preact runs
unmodified: it gets a `div` from the UI's document and calls the same DOM methods it calls in a
browser. There is no adapter. Components are JSX, state lives in
[`@preact/signals`](https://preactjs.com/guide/v10/signals), and every style is in `src/app.css`.

From the repository root:

```sh
pnpm install
pnpm build
pnpm --filter @examples/preact start
```

`start` runs the app through `@clack/ui/loader`, which runs the TSX as is and imports `app.css` as a
CSS module script. `pnpm --filter @examples/preact dev` uses `@clack/ui/loader/dev` instead, which
reloads the stylesheet in place whenever `app.css` changes.

The app fills the terminal's alternate screen. Press Ctrl+C to quit and restore the previous
screen. The add button's icon is a [Nerd Font](https://www.nerdfonts.com) glyph (`nf-fa-plus`).

## What it exercises

- An author stylesheet, adopted with `document.adoptedStyleSheets`: `:hover`, `:focus-visible`,
  `:focus-within`, `:has()`, `:active`, `light-dark()`, `color-mix()`, `accent-color` and
  `AccentColor`.
- A form: Enter in the draft field submits it, and the add button is its submit button. Buttons
  click on Enter or Space, and checkboxes toggle on Space.
- Labels: task rows are each checkbox's `<label>`, so a click anywhere on a row toggles it, and
  each field's gutter label is a `<label for>` that focuses its control.
- Native radio groups: the filter tabs and the accent picker's swatches are radio buttons, so each
  group is one Tab stop and the arrow keys check the next option, with no key handling in the
  app. The stylesheet draws them: `::checkmark` with no content hides a radio's mark, and
  `:has(input:checked)` fills the checked tab, fades done tasks and sets the root's `accent-color`
  from the checked swatch. The event log is an ARIA `log`.
- `:active`: a button darkens, through `color-mix()`, while the pointer holds it or Space is down on
  it, and a task's text dims while its row is pressed.
- Focus rings drawn from `outline` and `border-radius`, only where `:focus-visible` matches.
- CSS animations and transitions: log entries fade out with `@keyframes`, a new task flashes, and
  the root's `accent-color` eases to each pick from the `t` hue picker. The picks are the
  terminal's own palette colors (`-ansi-*`): with truecolor, ui hands css the palette the terminal
  reports, so the ease and the mixes use the terminal's real colors.
- Text fields scroll sideways to keep the caret in view as the draft grows past the field.
- Mouse input: hover, click and wheel, plus a pointer readout and an event log listening on the
  document, so they track blank cells outside the app too.
- Keyboard hints for the focused control, each key in a `kbd` that inverts while the key is held.
- Translucent colors, which tty blends over the terminal's background when the terminal reports
  truecolor and its background color.

`src/app.test.ts` drives the same app through a test terminal.

## Known gaps

This example still works around a few things ui, tty and css don't do yet. These workarounds
shouldn't be copied.

| Workaround in this example | Why | Tracked in |
| --- | --- | --- |
| A field's rule turns white once it has a value, through a `.filled` class set from JS | `:placeholder-shown` follows the `value` attribute, not the current value, so it keeps matching after you type | Untracked |
| Log entries are removed from JS once their fade has run | There are no `animationend` events yet | [ui#289](https://github.com/bombshell-dev/ui/issues/289), which needs [css#38](https://github.com/bombshell-dev/css/issues/38) |
| Spans the pointer or a width applies to are `display: flex` | Inline text paints into its parent's box, so an inline span can't be a pointer target, takes no width and draws no outline | Untracked; related to [tty#154](https://github.com/bombshell-dev/tty/issues/154) (styled runs in one text op) |
| Radio buttons drawn as tabs and swatches hide their mark with `width: 0px` and an empty `::checkmark` | `appearance: none` has no effect yet | [ui#285](https://github.com/bombshell-dev/ui/issues/285) |
| The pointer readout pads its coordinates with spaces to right-align them | Layout doesn't align content within a box yet: `text-align` and `justify-content` have no effect | [ui#290](https://github.com/bombshell-dev/ui/issues/290); wrapped text needs [tty#242](https://github.com/bombshell-dev/tty/issues/242) |

These are in the defaults ui draws, not in the example's code:

| Gap | Tracked in |
| --- | --- |
| A mix of palette colors, such as a pressed button's fill, keeps the RGB it computed to when the terminal switches to another theme of the same scheme; only a dark/light switch refreshes it. Plain palette colors follow at once | [tty#238](https://github.com/bombshell-dev/tty/issues/238) |
