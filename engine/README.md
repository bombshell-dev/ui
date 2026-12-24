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

Run `pnpm install` in `css/` and `ui/`, and put Zena v0.0.2-preview.2 on `PATH` (`css/scripts/zena.sh` downloads it).

```sh
ui/engine/build.sh                                  # from spike/
cd css && node ../ui/engine/test/flex.ts            # and the other files in test/
node ui/engine/demo.ts                              # from spike/, in a terminal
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
- `style.zena`, `build.zena`, `boxes.zena`, `layout.zena`, `inline.zena`, `breaks.zena`, `wrap.zena`, `flex.zena`, `flexlines.zena`, `grid.zena`, `table.zena`, `floats.zena`, `columns.zena`, `damage.zena`, `render.zena`: computed values to boxes, layout, damage tracking, and cells to terminal bytes.
- `generated.zena`, `controls.zena`: the content of pseudo-elements, and the values and parts form controls show.
- `replay.zena`: copies the HTML parser's output into css's tree store.
- `gen-abi.mjs`: re-exports css's ABI, so css's TypeScript host runs on this engine unchanged.
- `../tty-shim/`: tty's `createTerm()` on this engine.

## Form controls

The user-agent stylesheet in `main.zena` styles them, `::placeholder`, `::checkmark` and `::picker-icon` included, so an author stylesheet can restyle any part. A control shows its live value (`tree.setValue`, or `storeSetValue` over the ABI) or else the one in the document. Put `caret` on the control itself; in a textarea its text node works too. A value longer than its field is cut off: fields don't scroll.

## Results

Brotli -11, measured 2026-12-23:

| Engine | Bytes |
| --- | --- |
| Published css 0.2.0 + tty 0.14.2 + html 0.3.0 | 164,191 |
| `spike/zena-engine` | 170,543 |
| `spike/zena-engine-trimmed` at Zena `-O s` | 130,931 |
| `spike/zena-engine-trimmed` at Zena `-O 1` | 126,833 |
| The same without animations | 113,759 |
| The same without the HTML parser | 106,911 |
| The same without either | 95,007 |

The last three were stubbed in source and only built, not tested. They and the `-O s` build predate the flex fixes, which add 1,069 bytes.

126 of the 138 tty tests pass. Of the rest, 9 need tty's own `border.bg`, 2 differ because CSS breaks at zero-width spaces, and 1 checks Clay's clip depth limit.

Not implemented: images, counters and quotes in `content`, `::marker`, animated pseudo-elements, input parsing, terminal detection, kitty graphics, hyperlinks, underline styles and thin borders. The `gaps` lists in `test/chrome/*.cases.ts` name the box layout CSS that differs from Chrome, such as subgrid and splitting tables between columns.
