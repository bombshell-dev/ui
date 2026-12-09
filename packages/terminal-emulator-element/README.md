# `@bomb.sh/terminal-emulator-element`

Import `@bomb.sh/terminal-emulator-element/define` in a browser bundle to register `<bombshell-terminal-emulator>` and add its TypeScript DOM tag mapping. The package root exports the `BombshellTerminalEmulator` constructor for manual registration. When developing from this workspace, build both entry points with `pnpm --filter @bomb.sh/terminal-emulator-element build`.

This example echoes the keys you type by piping the terminal's input back to its screen.

```html
<style>
  #term {
    width: 100%;
    height: 18rem;
    font: 16px ui-monospace, monospace;
  }
</style>

<bombshell-terminal-emulator id="term"></bombshell-terminal-emulator>

<script type="module">
  import '@bomb.sh/terminal-emulator-element/define';

  const term = document.querySelector('#term');
  await term.ready;
  await term.write(`Ready (${term.cols} × ${term.rows})\r\n`);
  term.focus();
  await term.input.pipeTo(term.writable);
</script>
```

CSS sets the terminal's width, height, font size and font family. Ghostty fits whole cells into the content box and reserves space for its scrollbar. On a visible element, read `term.cols` and `term.rows` after `await term.ready`. When the grid changes, the element dispatches a `resize` custom event with `{ cols, rows }` in `event.detail`.

## Connecting a demo

`term.input` is a `ReadableStream<Uint8Array>` of terminal input, including key presses and terminal replies. Send these bytes to the application. Send its output back with `await term.write(chunk)` or `await output.pipeTo(term.writable)`. Both accept strings and byte arrays. Callback-based producers can use `term.write(bytes, callback)`. Writes can start as soon as the element is connected. Removing it closes its input and disposes its screen. Reconnecting it starts a fresh screen with new streams.

For an `@bomb.sh/tty` demo, feed input chunks to `input.scan(bytes)` and write the output bytes from `tty.render(ops)`. Pass the initial cell count to `createTerm({ width: term.cols, height: term.rows })`. To resize an existing renderer, update its dimensions and render the current frame again.

```js
term.addEventListener('resize', ({ detail: { cols, rows } }) => {
  tty.update([{ type: 'resize', width: cols, height: rows }]);
  term.write(tty.render(ops).output);
});
```

For an `@clack/ui` demo running in Node, send the initial `{ cols, rows }` to the process after `term.ready`. Forward `term.input` bytes to a Node readable stream, and connect a Node writable stream to send the application's output back to `term.write()` in the browser. Initialize the UI with those streams and the measured dimensions.

```js
// In the Node process
const ui = await createUI({ input, output, width: cols, height: rows, signal });
```
