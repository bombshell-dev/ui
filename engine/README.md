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

`TTY` is a checkout of tty's `nmoo/spike/display-block` branch. After changing css's exports, run `node ui/engine/gen-abi.mjs`.

## Units

A cell is 8 by 16 CSS px, as bombshell-dev/tty#201 proposes, so `1ch` is a column and `1lh` a row. Layout is in px and keeps fractions; only `render.zena`, damage, hit testing and the caret turn px into cells. The pixel size a terminal reports plays no part in layout. Box positions (`boxX` and the rest) are in px, and `hit`, `pointer` and `caretAt` are in cells.

Backgrounds at a fraction of a cell are drawn in eighths by `fillSmooth`, whether or not the box is moving. That one call is the place to round boxes at rest to whole cells.

`cellSize(w, h)` sets another size. Most tests use 1 by 1, so their lengths read as cells.

## Map

- `main.zena`: exports and the frame lifecycle (style, build, layout, paint).
- `eval-start.mjs`: the build step that runs the variable initializers ahead of time.
- `style.zena`, `build.zena`, `boxes.zena`, `layout.zena`, `inline.zena`, `breaks.zena`, `wrap.zena`, `flex.zena`, `flexlines.zena`, `grid.zena`, `table.zena`, `floats.zena`, `margins.zena`, `columns.zena`, `case.zena`, `damage.zena`, `render.zena`, `links.zena`: computed values to boxes, layout, damage tracking, and cells to terminal bytes.
- `generated.zena`, `controls.zena`: the content of pseudo-elements, and the values and parts form controls show.
- `replay.zena`: copies the HTML parser's output into css's tree store.
- `gen-abi.mjs`: re-exports css's ABI, so css's TypeScript host runs on this engine unchanged.
- `../tty-shim/`: tty's `createTerm()` on this engine.

## Form controls

The user-agent stylesheet in `main.zena` styles them, `::placeholder`, `::checkmark` and `::picker-icon` included, so an author stylesheet can restyle any part. A control shows its live value (`tree.setValue`, or `storeSetValue` over the ABI) or else the one in the document. Put `caret` on the control itself; in a textarea its text node works too. A value longer than its field is cut off: fields don't scroll.

## Lines and links

`text-decoration-style` and `text-decoration-color` need a terminal that has them: `styledUnderlines(1)`, from tty's `styledUnderline` capability. Until then every underline is plain. A cell shows one underline, the innermost.

Text inside `<a href>` is an OSC 8 link. The target must be an absolute URL, since a document has no base URL yet: text with a relative or `javascript:` one isn't linked. As in tty, it must also be printable ASCII and is sent unchanged. Text with any other isn't linked, and `hrefInvalid()` is 1 after that frame.

`border-width: thin` is a line one cell wide, like `1px`. tty's `"thin"` instead draws an underline or overline that takes no room.

## Results

Brotli -11, measured 2026-12-24:

| Engine | Bytes |
| --- | --- |
| Published css 0.2.0 + tty 0.14.2 + html 0.3.0 | 164,191 |
| `spike/zena-engine` | 170,543 |
| `spike/zena-engine-trimmed` | 159,900 |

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
node --import ./engine/register.mjs app.ts                     # an app on the engine, with Node 24 or later
```

The engine reads the tree that ui#228 already keeps in css for selectors, so there is no second copy of the document. `layout: 'flex'`, the default, is ui's own model written as a stylesheet: every box is a flex row as wide as its content, and 1px is one cell. `layout: 'css'` is a browser's model, with cells of 8 by 16px.

All of ui's tests pass with tty. With the engine all but these six do:

| Test | Why |
| --- | --- |
| Two that collect text from a nested element | ui gives nested inline text its outer element's color, and flows a `div` in a `span` as text. The engine does what CSS says. |
| The box around inline text is the pointer's target | The engine hits the `span` itself. |
| The basic example's colors | The engine sends no color for a space, where it can't be seen. |
| Two where a render fails | They make tty fail, by overflowing its buffer or through a getter the engine never calls. `main propagates a failure while a frame is rendered` covers both renderers. |

The tests in `layout.test.ts` check the ops ui sends tty, so they don't exercise the engine. Random pages drawn by both renderers and compared cell by cell look the same in 195 of 200 cases when they fit the screen. When they don't, only 3 in 10 do: CSS shrinks items in proportion to their size, down to their longest word, and Clay doesn't.

Milliseconds for one update in ui, from change to written frame, at 1,000 components:

| | tty | Engine |
| --- | --- | --- |
| A text changes, in a flat page | 0.99 | 0.36 |
| A text changes, in a page of deeply nested rows | 0.75 | 1.73 |
| The same with `layout: 'css'` | | 0.89 |

When every box is as wide as its content, one text's width is part of every box around it, so there is little for incremental layout to skip.

Not connected: `element.style` drops properties ui doesn't know, so grid and the rest are only reachable through the `style` attribute. Nor are scrolling or pointer shapes.
