# Unified engine spike

One WebAssembly module that parses HTML, runs the CSS cascade, and lays out, paints and diffs terminal frames. It links the Zena sources of `@bomb.sh/html` and `@bomb.sh/css` with a new layout and paint layer in this directory. This is a throwaway spike.

## Set up

The build and tests expect three checkouts side by side:

```
spike/
  css/    bombshell-dev/css
  html/   bombshell-dev/html, branch spike/zena-engine
  ui/     bombshell-dev/ui
```

css and ui come in two matching pairs:

| css and ui branch | css it builds on |
| --- | --- |
| `spike/zena-engine` | every CSS feature, from before css was trimmed |
| `spike/zena-engine-trimmed` | css `main` at 0.2.0 |

`spike/zena-engine-ui` in ui is `spike/zena-engine-trimmed` with [ui#228](https://github.com/bombshell-dev/ui/pull/228) merged in, and `@clack/ui` drawing with the engine. It uses the same css branch.

Run `pnpm install` in `css/` and `ui/`, and put Zena v0.0.2-preview.2 on `PATH` (`css/scripts/zena.sh` downloads it).

```sh
ui/engine/build.sh                                  # from spike/
cd css && node ../ui/engine/test/flex.ts            # and the other files in test/
node ui/engine/demo.ts                              # from spike/, in a terminal
node ui/engine/gallery.ts                           # layouts Clay has no way to express
TTY=<checkout> ui/tty-shim/run.sh                   # tty's own tests on this engine
```

`test/chrome.ts` compares box layout with Chrome's, for each `test/chrome/*.cases.ts` group or those named. Chrome's boxes are recorded in `<group>.json`: after changing cases, record again with `node ui/engine/test/chrome/record.ts <group>`. `--fuzz <seed>` checks 300 new random trees per group, and `--incremental <seed>` checks that restyling random trees gives the same layout as starting afresh. Recording and fuzzing need Chrome, at `CHROME` if it isn't in `/Applications`. Text is set in a font `test/chrome/font.ts` makes, with one-cell ASCII and two-cell wide characters.

`test/chrome/animation.ts` compares animations and transitions the same way: both engines run the same steps, and boxes, opacity, filters and colors are read at the same times. `--record` asks Chrome again.

`filter: blur()` is the one filter that paints, since a cell can't be blurred. Text comes apart: each ASCII glyph, past the radius where it stops being legible, shows letters that look like it, then block and line pieces of its shape, and from a radius of one cell on also those of the letters around it. `gen-blur.mjs` works that table out from a font, in Chrome: two glyphs look alike at a radius when they are close once both are blurred by it. Backgrounds fade at their edges over the radius, as `░▒▓` in an ordered dither, and stay inside their box, where a browser's blur also reaches out. On an inline element it blurs the text only. Borders and wide characters stay sharp, and a filter makes no stacking context or containing block. `test/blur.ts` tests it.

While an animation or transition of `opacity` or `color` runs, the text it fades is drawn in 16 levels a channel. Terminals that draw on the GPU cache a picture of every glyph in every color, and exact fades fill that cache: 18 seconds of the form demo made 4,754 of them in xterm.js, now 1,410. Colors at rest and backgrounds are exact. `test/fading.ts` tests it.

`TTY` is a checkout of tty's `nmoo/spike/display-block` branch. After changing css's exports, run `node ui/engine/gen-abi.mjs`.

## Units

A cell is 8 by 16 CSS px, as bombshell-dev/tty#201 proposes, so `1ch` is a column and `1lh` a row. Layout is in px and keeps fractions; only `render.zena`, damage, hit testing and the caret turn px into cells. The pixel size a terminal reports plays no part in layout. Box positions (`boxX` and the rest) are in px, and `hit`, `pointer` and `caretAt` are in cells.

Backgrounds at a fraction of a cell are drawn in eighths by `fillSmooth`, whether or not the box is moving. That one call is the place to round boxes at rest to whole cells.

`cellSize(w, h)` sets another size. Most tests use 1 by 1, so their lengths read as cells.

## Map

- `main.zena`: exports and the frame lifecycle (style, build, layout, paint).
- `eval-start.mjs`: the build step that runs the variable initializers ahead of time.
- `style.zena`, `build.zena`, `boxes.zena`, `layout.zena`, `inline.zena`, `breaks.zena`, `clusters.zena`, `wrap.zena`, `flex.zena`, `flexlines.zena`, `grid.zena`, `table.zena`, `floats.zena`, `margins.zena`, `columns.zena`, `case.zena`, `damage.zena`, `render.zena`, `links.zena`: computed values to boxes, layout, damage tracking, and cells to terminal bytes.
- `generated.zena`, `controls.zena`: the content of pseudo-elements, and the values and parts form controls show.
- `replay.zena`: copies the HTML parser's output into css's tree store.
- `gen-clusters.mjs`: writes the table in `clusters.zena`, from the Unicode data in Node.
- `gen-abi.mjs`: re-exports css's ABI, so css's TypeScript host runs on this engine unchanged.
- `../tty-shim/`: tty's `createTerm()` on this engine.

## Form controls

The user-agent stylesheet in `main.zena` styles them, `::placeholder`, `::checkmark` and `::picker-icon` included, so an author stylesheet can restyle any part. A control shows its live value (`tree.setValue`, or `storeSetValue` over the ABI) or else the one in the document. Put `caret` on the control itself; in a textarea its text node works too. A one-line field scrolls to keep the caret in view, and shows its value from the start without one. A textarea doesn't scroll, so a longer value is cut off.

## Lines and links

`text-decoration-style` and `text-decoration-color` need a terminal that has them: `styledUnderlines(1)`, from tty's `styledUnderline` capability. Until then every underline is plain. A cell shows one underline, the innermost.

Text inside `<a href>` is an OSC 8 link. The target must be an absolute URL, since a document has no base URL yet: text with a relative or `javascript:` one isn't linked. As in tty, it must also be printable ASCII and is sent unchanged. Text with any other isn't linked, and `hrefInvalid()` is 1 after that frame.

A border is a line of its own, one cell wide, at any width up to a cell. The exception is the bottom border of a box one row tall with content, or a field, and no top border: it has no row to go in, so it underlines the content in the border's color. A terminal without colored underlines draws the line in each cell's text color, so there only blank cells show the border's, as in tty. ui also counts xterm.js in VS Code and the Claude app as having them. `height: 1lh; box-sizing: border-box; border-bottom: 1px solid` is a ruled field.

`AccentColor` is the palette's cyan and `AccentColorText` its black. The engine doesn't know a palette color's RGB, so a transition to or from one jumps.

Until the terminal reports its background, translucent text fades toward black when it is light and toward white when it is dark, where tty paints it in full, and a fill under half opaque is left out. `@clack/ui` asks for the colors again on the first key or mouse event, since a terminal in a hidden tab may not answer at startup.

## Results

Brotli -11, measured 2026-12-24:

| Engine | Bytes |
| --- | --- |
| Published css 0.2.0 + tty 0.14.2 + html 0.3.0 | 164,191 |
| `spike/zena-engine` | 170,543 |
| `spike/zena-engine-trimmed` | 163,203 |

Layout, by what the engine loses when that part's functions are emptied:

| Part | Bytes |
| --- | --- |
| Grid | 6,827 |
| Tables | 5,213 |
| Columns | 2,741 |
| Floats | 1,291 |
| `text-wrap: balance` and `pretty` | 572 |
| All five | 16,341 |
| All layout, with building boxes | 33,908 |
| All layout but those five | 17,567 |
| Clay in tty 0.14.2, at `-O2` as tty ships it | 20,199 |
| Clay in tty 0.14.2, at `-Oz` | 13,053 |

Layout time in ms, medians on an Apple M1, 120 by 40 cells:

| | Engine | Clay |
| --- | --- | --- |
| 200 rows of 4 cells, first frame | 1.45 | 0.70 |
| One cell's text changes | 0.06 | 0.31 |
| The width changes | 0.34 | 0.38 |
| 40 paragraphs, first frame | 0.40 | 0.21 |
| One paragraph's text changes | 0.02 | 0.03 |
| The width changes | 0.09 | 0.08 |

Clay lays everything out again each frame. The engine's first frame and width changes leave out style, its text changes include it, and all include building boxes.

First-frame style time in ms, on the same machine. Elements with the same declarations and parent style share one computed style (`cascade-share.zena` in css), so it follows the number of different styles more than the number of elements:

| | New process | Warm |
| --- | --- | --- |
| 200 rows of 4 cells | 4.4 | 0.95 |
| Without sharing | 11.7 | 3.96 |
| 40 paragraphs | 1.9 | 0.14 |
| Without sharing | 2.2 | 0.23 |

Start time in ms, in a new process, for 20 rows built through the tree store (medians of 50):

| | Before | Now |
| --- | --- | --- |
| Compile the module | 1.05 | 1.10 |
| Instantiate it, with the user-agent stylesheet | 5.89 | 4.67 |
| First frame, with adding the page's stylesheet and nodes | 6.53 | 5.68 |
| Total | 13.91 | 11.77 |

Most of it is V8 compiling each function on its first call. `eval-start.mjs` runs the variable initializers at build time, the HTML parser's tables load on the first `parseDocument`, and `wasm-opt` inlines less, so that one call compiles less. Saving all of `init()`'s work the same way would take about 3 ms more off instantiating, but add 1.8 ms to the first stylesheet and 29 KB to the engine.

The same rows, as one flex container each, one grid, or one table (`test/bench-modes.ts`):

| | Text changes | Width changes |
| --- | --- | --- |
| Flex rows | 0.03 | 0.39 |
| Grid | 0.13 | 0.22 |
| Table, fixed | 0.20 | 0.67 |
| Table, automatic | 0.44 | 0.77 |

127 of the 138 tests in tty's `nmoo/spike/display-block` branch pass. So do 58 of the 66 hyperlink and underline tests on its `main`: 4 have targets that tty takes or rejects as text and this engine as URLs, 3 need titles, which the engine sends but the shim doesn't, and 1 wants an underline color sent that the text already has. Of the rest, 9 need tty's own `border.bg`, 1 wants a run of wide characters kept whole where CSS breaks it, and 1 checks Clay's clip depth limit.

Not implemented: images, counters and quotes in `content`, `::marker`, animated pseudo-elements, input parsing, terminal detection, kitty graphics, `scale`, `rotate` and `visibility: collapse` in tables. Nothing scrolls: `overflow: auto` cuts its content off, and `position: sticky` holds a box in the part that shows. The `gaps` lists in `test/chrome/*.cases.ts` name the box layout CSS that differs from Chrome, such as subgrid and splitting tables between columns.

## In `@clack/ui`

`createUI()` draws with the engine when `@bomb.sh/css` resolves to `engine/build/host/`, which `build.sh` writes: css's TypeScript with the engine as its wasm. Otherwise it draws with tty as before. `renderer: 'tty'` keeps tty in either case.

```sh
UI_ENGINE=1 node_modules/.bin/vitest run --project unit        # ui's tests on the engine
UI_ENGINE=flex node_modules/.bin/vitest run --project unit     # the same with tty's layout
node --import ./engine/register.mjs app.ts                     # an app on the engine, with Node 24 or later
```

The engine reads the tree that ui#228 already keeps in css for selectors, so there is no second copy of the document. These work through it:

- `layout: 'css'`, the default: a browser's layout, with cells of 8 by 16px. `body` is as tall as its content and its background covers the screen.
- `element.style` takes any property css knows, and `<style>` elements are author sheets in document order.
- A field shows its live value, with the caret at its selection and always in view. The pointer's shape follows `cursor` where the terminal can change it.

`layout: 'flex'` is ui's own model written as a stylesheet, kept to compare with tty: every box is a flex row as wide as its content, and 1px is one cell.

### Moving a layout over

- Boxes are blocks as wide as their parent. A row of them needs `display: flex`.
- `1px` is an eighth of a column or a sixteenth of a row. Use `ch` and `lh` for cells.
- Whitespace collapses. Padding a string with spaces needs `white-space: pre`, or better a width.

### Tests

All of ui's tests pass with tty, which skips those that need the engine. With `UI_ENGINE=1`, 23 of 424 fail. 16 are in `style-rendering.test.ts` and spell out the old layout, as do the basic example's, two that click at positions the old layout gave, and one about unchanged siblings. The other three also fail with `UI_ENGINE=flex`:

| Test | Why |
| --- | --- |
| The box around inline text is the pointer's target | The engine hits the `span` itself. |
| Two where a render fails | They make tty fail, by overflowing its buffer or through a getter the engine never calls. `main propagates a failure while a frame is rendered` covers both renderers. |

With `UI_ENGINE=flex` six fail: those three, the basic example's, which expects a color on spaces, and two that expect nested inline text in its outer element's color.

The tests in `layout.test.ts` check the ops ui sends tty, so they don't exercise the engine.

### Speed

Milliseconds for one update in ui, from change to written frame, at 1,000 components of 80 by 24:

| | tty | Engine |
| --- | --- | --- |
| A text changes, in a flat page | 0.92 | 0.34 |
| A text changes, in nested boxes | 0.72 | 0.41 |
| A color changes | 0.92 | 0.27 |
| 100 colors change | 1.09 | 4.4 |

Each changed `style` attribute is parsed and cascaded on its own, about 40µs apiece, which is where 100 at once go.

### The Preact form

```sh
pnpm --dir examples/preact start     # Node 24 or later, after engine/build.sh
```

`examples/preact` is the form demo from `8facfca`, laid out by a stylesheet. It no longer pads labels to a width, tracks hover and focus in state, mixes translucent colors by hand or steps its fades from JavaScript. The stylesheet is `src/app.css`.

It also adds what the original did not have: a meter that grows in eighths of a cell, tasks that slide in one after another as noise that settles into words letter by letter, over the ones they replace when none stays,, an undo notice that dithers in over the page, text that comes apart as it leaves and together as it enters, and an event pane that hides in a narrow terminal. All of its motion is transitions: `@starting-style` gives what something new comes from, and `display` with `allow-discrete` keeps it on screen until it has left. The app marks what leaves `inert`, which also takes it out of the focus order; ui doesn't yet skip elements that are only `display: none`.

### Not connected

- Scrolling.
- `clientX` and `clientY` are in cells, though layout is in px.
- Clicking a checkbox or its label doesn't toggle it, with either renderer.
