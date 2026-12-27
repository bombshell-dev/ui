# Preact example

A small task list rendered by [Preact](https://preactjs.com) into `@clack/ui`. Preact runs
unmodified: it gets a `div` from the UI's document and calls the same DOM methods it calls in a
browser. There is no adapter.

From the repository root:

```sh
pnpm install
pnpm build
pnpm --filter @examples/preact start
```

The app fills the terminal's alternate screen. Press Ctrl+C to quit and restore the previous
screen. The add button's icon is a [Nerd Font](https://www.nerdfonts.com) glyph (`nf-fa-plus`).

## What it exercises

- Controlled `input` with a placeholder, `button`s, checkboxes, and a keyed list that re-sorts
  (newest first, done last).
- Filter tabs as `button`s with `aria-pressed`, a roving `tabindex`, and arrow, Home, and End keys.
- Clicking a label focuses its control.
- Mouse input: hover, click, and wheel, plus a pointer readout and an event log listening on the
  document, so they track blank cells outside the app too.
- `requestAnimationFrame` on the UI's window, driving the log's fade on a 60 fps frame clock.
- `matchMedia('(prefers-color-scheme: dark)')`, switching between white and black ink as the
  terminal changes theme.
- Translucent colors, which tty blends over the terminal's background when the terminal reports
  truecolor and its background color.

`src/app.test.ts` drives the same app through a test terminal.

## Known gaps

This example still works around a few things ui, tty, and css don't do yet. These workarounds
shouldn't be copied. Until they're gone, this is a working example, not the reference one.

| Workaround in this example | Why | Tracked in |
| --- | --- | --- |
| Hover and focus are tracked in JS (`onPointerEnter`, `onFocus`, ...) and applied as inline styles: label colors and weight, field and tab rules, bold task rows | No author stylesheets yet, so `:hover`, `:focus`, `:focus-within`, and `:has()` rules can't be written | [ui#260](https://github.com/bombshell-dev/ui/pull/260) (`adoptedStyleSheets`), [ui#157](https://github.com/bombshell-dev/ui/issues/157) (restyling after state changes) |
| A field's rule turns white once it has a value, checked against `value` in JS | `:placeholder-shown` follows the `value` attribute, not the current value, so it keeps matching after you type | Untracked |
| White or black ink for subtle text, rules, and fills is picked from `matchMedia` in JS. Body text sets no color, so it stays the terminal's own: a terminal that doesn't report its background reads as light | `light-dark()` doesn't resolve against the color scheme | [css#22](https://github.com/bombshell-dev/css/pull/22) |
| The log fades with `requestAnimationFrame` and a hand-written `ease-in` | ui doesn't run CSS transitions yet. `@bomb.sh/css` 0.3 does, text color included, but ui never gives it the frame time and stops rendering after one frame | Untracked |
| Clicking a task's row toggles it | Clicking a checkbox doesn't toggle it | [ui#134](https://github.com/bombshell-dev/ui/issues/134) |
| You can tab to a task but can't check it off from the keyboard; Enter in the draft field is handled in `onKeyDown` | Enter and Space don't activate buttons or checkboxes | [ui#11](https://github.com/bombshell-dev/ui/issues/11) |
| Labels are `display: flex` spans | Inline text paints into its parent's box, so an inline span can't be a pointer target | Untracked; related to [tty#154](https://github.com/bombshell-dev/tty/issues/154) (styled runs in one text op) |

These are in the defaults ui draws, not in the example's code:

| Gap | Tracked in |
| --- | --- |
| Text fields fill solid gray; a focused field or button fills white, even after a mouse click; buttons don't change on hover | [ui#262](https://github.com/bombshell-dev/ui/pull/262) (translucent state layers) |
| ui computes inherited `accent-color` and `font-weight` itself | [ui#261](https://github.com/bombshell-dev/ui/pull/261), [css#20](https://github.com/bombshell-dev/css/issues/20), [ui#168](https://github.com/bombshell-dev/ui/issues/168) |
| Checkbox and radio marks are glyphs hardcoded in ui, not generated content | [ui#263](https://github.com/bombshell-dev/ui/issues/263), [css#23](https://github.com/bombshell-dev/css/pull/23), [css#24](https://github.com/bombshell-dev/css/pull/24) |
| Typing past the end of the field scrolls the caret out of view | [tty#234](https://github.com/bombshell-dev/tty/pull/234) (spec), [tty#235](https://github.com/bombshell-dev/tty/pull/235) |
