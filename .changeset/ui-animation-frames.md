---
'@clack/ui': minor
---

Add a `clock` option to `createUI`. Use `fps(rate)` to pace rendering at a fixed frame rate, or use the default `asap()` to render as soon as work is ready. [#170](https://github.com/bombshell-dev/ui/pull/170)

Add `requestAnimationFrame` and `cancelAnimationFrame` to the render loop and `Window`. Callbacks receive the frame clock’s timestamp, and their DOM changes are included in the same frame. [#171](https://github.com/bombshell-dev/ui/pull/171)
