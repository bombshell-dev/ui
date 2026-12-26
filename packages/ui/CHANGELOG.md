# @clack/ui

## 0.1.0

### Minor Changes

- f03b4ae: Adds a `probe` option to `createUI()`. `'swap'`, the default, paints at once and paints again once the terminal has answered a probe (one repaint for all of its replies), so theme colors, translucent fills and color depth that resolve after the first frame show without waiting for another change. `'block'` holds the first frame until the terminal has answered the probe, for at most 200 milliseconds
- 3f01f15: Adds `document.createTreeWalker()`, `TreeWalker` and `NodeFilter`, so templates can be walked as Solid 2 does
- bbbea65: Adds a default `cursor: text` to `textarea` and text-like `input`s, including ones with a missing or unknown `type`, so the pointer turns into a text cursor over fields that take typing
- f7b2c93: Adds `window.matchMedia()`, with `MediaQueryList` and `MediaQueryListEvent`. `createUI` subscribes to the terminal's color scheme notices (mode 2031), so `(prefers-color-scheme: dark)` follows the terminal and fires `change` when it switches between dark and light. A terminal that names no scheme but reports its background counts as dark when that background is. The css engine's copy of each document gets the same scheme, for `@media (prefers-color-scheme)`, `color-scheme` and `light-dark()` once styles are computed there.
- a4588d2: Computes element styles with `@bomb.sh/css`. The built-in stylesheet is now real CSS, and inline styles, inheritance, and the cascade follow CSS. Border widths now accept `medium` and `thick`. A `1px` or `thin` border draws as a thin line inside the edge cells, and wider borders, including the default `medium`, draw whole cells. To keep a full-cell border, use `medium` instead of `1px`.
- fc09ae7: Add attribute factories and Element attribute operations backed by an ordered NamedNodeMap.
- ed10c9f: Add DOM element, text, and comment creation with string conversion, element name validation, ASCII-only HTML name casing, and node ownership and metadata. Add the CharacterData base class and enable the existing WPT creation tests.
- aa3e927: Support Text and Comment nodeValue and textContent assignment and normalize CharacterData data assignments to strings, treating null as an empty string.
- bd069ea: Add node removal and processing-instruction nodes, and enable upstream removal tests for elements, text, comments, and processing instructions.
- 7e64ec2: Adds [`Node.cloneNode`](https://developer.mozilla.org/en-US/docs/Web/API/Node/cloneNode), [`Document.importNode`](https://developer.mozilla.org/en-US/docs/Web/API/Document/importNode) and [`Document.adoptNode`](https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptNode). Cloning a template copies its contents. An HTML element's `tagName` is now uppercased only while it belongs to an HTML document, and `new Document()` no longer needs a notify callback.
- d163763: Adds [`Node.compareDocumentPosition()`](https://developer.mozilla.org/en-US/docs/Web/API/Node/compareDocumentPosition) and the `Node.DOCUMENT_POSITION_*` constants, so you can tell where one node sits relative to another, including attributes and nodes in separate trees.
- 24a95ca: Add provisional namespace-aware element creation with qualified-name validation and span element types, and enable the upstream createElementNS tests.
- fa9cdd7: Add [HTMLElement.dataset](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/dataset) as a live [DOMStringMap](https://developer.mozilla.org/en-US/docs/Web/API/DOMStringMap) backed by the element's data attributes.
- b148b6d: Add a live, same-object `Document.forms` collection with named lookup of HTML form elements.
- 2df3072: Adds `Document.title` and `HTMLTitleElement.text`, and reflects the document title in the terminal window title.
  
  `createUI()` saves the terminal's own title on start and restores it on exit, or whenever `document.title` becomes empty. `<head>` and `<title>` content no longer renders on screen.
- 83e840c: Support native event listeners and bubbling through the UI's node tree.
- d9a3bbe: Add Element.matches() and :focus, :focus-within, and :focus-visible matching.
  Treat focused elements as focus-visible in the terminal.
  Notify the renderer of the previous and next focused elements when focus changes.
- 4878f79: Add programmatic element focus and blur, document.activeElement tracking, and trusted focus events.
- 553b897: Add HTML focusability checks for [HTMLElement.focus()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/focus) and reflected [disabled attributes](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/disabled) on form controls.
- d0e417f: Add the `:hover` pseudo-class. Elements now hold a set of user agent states shaped like `CustomStateSet`, and `:focus` and `:hover` both match against it. Native pointer events set `hover` on the element under the pointer and its ancestors, and removing a node clears it.
- fb7da7b: Reflect the inert attribute on HTML elements and prevent programmatic focus inside inert subtrees.
- a745347: Adds an [`Element.innerHTML`](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML) setter that parses HTML fragments with `@bomb.sh/html`. Setting it on a `template` element, in an XML document, or with markup that contains a `template` throws `NotSupportedError`.
- c2d5324: Move the caret in single-line text inputs with the arrow keys. Left and Right
  move across grapheme boundaries or collapse an existing selection; Up and Down
  move to the start and end. Readonly inputs remain navigable.
- 39e8427: Support Backspace and Delete in text inputs, including selection replacement,
  grapheme boundaries, and cancelable beforeinput events followed by input events.
- 28c2b99: Add value and selection handling for text inputs, including setSelectionRange()
  and setRangeText(). Native character insertion dispatches cancelable beforeinput
  events followed by input events.
- f309db6: Add readline key bindings to focused text inputs: word motion and deletion
  (Alt/Ctrl+Arrow, Ctrl+W, Alt+Backspace, Alt+D), line kills (Ctrl+U, Ctrl+K),
  Ctrl+A/E/B/F/H/D, and Home/End, all extendable with Shift where they move.
  Where these clash with browser defaults, the terminal binding wins.
- c93eb91: Extend and shrink text-input selections with Shift+Arrow. Preserve the selection
  anchor while moving across grapheme boundaries or to either end of the input,
  including in readonly controls.
- 07052b0: Add label control association and focus forwarding.
- cc4d208: Add `KeyboardEvent` and `createNativeDispatch(document)` to deliver native keydown and keyup events to the focused element.
- aff2e8f: Add Node nextSibling and previousSibling properties that reflect the current tree after insertion, reordering, removal, and reparenting.
- 360104c: Add a shared `ParentNode` mixin for `Document`, `Element`, and `DocumentFragment`, with selector queries, `append()`, and element-child accessors. `children` now returns a cached, live `HTMLCollection`; use `Array.from(children)` when array methods are needed.
- 12e50d4: Adds [`DOMParser`](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser) for `text/html`, which parses into a new document that nothing renders. The XML types throw `NotSupportedError`. Documents now report [`contentType`](https://developer.mozilla.org/en-US/docs/Web/API/Document/contentType), and their [`location`](https://developer.mozilla.org/en-US/docs/Web/API/Document/location) is `null`.
- b0fc834: Add `UIEvent`, `MouseEvent`, `PointerEvent` and `WheelEvent`, and dispatch terminal mouse input to the element under the pointer. `createUI` turns on mouse tracking, unless `mouse: false` is passed, and hit-tests each report against the boxes of the last rendered frame. `createNativeDispatch(document, { elementFromPoint })` takes native pointer and wheel events and delivers pointer events, compatibility mouse events, boundary events, `click` and `auxclick`, focusing the nearest focusable ancestor on press.
- cd9a8c9: Add `querySelectorAll()` methods to `Document`, `Element`, and `DocumentFragment`.
- 3799f22: Add cancelable Tab and Shift+Tab focus navigation with tabindex ordering and wrapping.
- 32c2bb5: Add `tabIndex` property on HTML elements, and introduce Button / Focusable mixin
- cfd2b2e: Adds `HTMLTemplateElement` and [`template.content`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement/content). Setting `innerHTML` on a template, or parsing markup that contains a `template`, now fills its contents instead of throwing `NotSupportedError`. `innerHTML` and `outerHTML` serialize a template's contents, not its children. Template contents belong to a separate document that is never rendered, so changes to them do not trigger a render.
- baa93e3: Add node parent relationships and basic insertion and removal operations, with appendChild delegating to insertBefore.
- 7d74671: Adds `SVGElement`, `HTMLMediaElement`, `HTMLAudioElement` and `HTMLVideoElement`, and makes `element.attributes` iterable, so frameworks that check these interfaces or iterate attributes work
- c022e9c: Adds `Element.className` and `Element.classList` with `DOMTokenList`, so classes can be read and toggled from script
- 84e32f2: Match `:focus-visible` only when focus should be indicated: after keyboard interaction, or on elements that take typed text, rather than on every focused element.
- a9c2f35: Adds `color-mix()` with `currentcolor` to color properties, so a color can be a translucent version of the text color, and draws the `<kbd>` keycap's edge that way, so it stays visible on a light keycap. Colors computed to the `color(srgb …)` form, such as other `color-mix()` results, now paint too
- 16e00b6: Adds [`HTMLParagraphElement`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLParagraphElement). `<p>` elements now use it instead of `HTMLUnknownElement`.
- dc847e8: Adds `ui.window` and `ui.applyShims(target)`, so frameworks that read browser globals, such as React, Vue, Solid, Svelte and Ember, can render into a UI. Import the framework after applying the shims:
  
  ```ts
  const ui = await createUI(options);
  using _ = ui.applyShims(globalThis);
  const { mount } = await import('./app.ts');
  ```
  
  The window also has `getSelection()` and an empty `customElements` registry.
- 1513d99: Adds `CSSStyleDeclaration.removeProperty()`, so a style can be cleared and its old value returned
- 32d687f: Adds pointer tracking to `createUI`, so the terminal's pointer shape follows the CSS `cursor` of the box under the pointer as it moves
- 7cdd4b5: Adds `value`, `defaultValue`, `textLength` and `type` to `HTMLTextAreaElement`. A text area now holds an edited value apart from its text content, and `form.reset()` restores it
- 4361834: Adds `MutationObserver` and the ChildNode and ParentNode methods `before()`, `after()`, `replaceWith()`, `prepend()`, `replaceChildren()` and `replaceChild()`, so frameworks that observe or reorder nodes can render into a UI. Setting an attribute to its current value now queues a mutation record, as the DOM spec requires.
- fc78417: Adds `font-weight`, so text with a weight of 600 or more, including `bold`, draws in the terminal's bold style. It is inherited and accepts `normal`, `bold` or a number from 1 to 1000
- c60658e: Adds `HTMLFormElement` with `reset()`, a `form` property on form controls, and form control state: `checked` and `defaultChecked` on inputs, `options`, `value` and `selectedIndex` on selects, `name` on form controls and `value` on buttons. Frameworks can now read, set and reset form state, `:checked` matches checked inputs and selected options, and radio buttons group by their form
- 5c6d3d4: Require an AbortSignal when creating a UI. Stop the UI by aborting the signal and await main() for in-flight output and terminal restoration; UI instances no longer implement AsyncDisposable. Terminal settings are applied only when main() starts.
- f596e48: Add a `clock` option to `createUI`. Use `fps(rate)` to pace rendering at a fixed frame rate, or use the default `asap()` to render as soon as work is ready. [#170](https://github.com/bombshell-dev/ui/pull/170)
  
  Add `requestAnimationFrame` and `cancelAnimationFrame` to the render loop and `Window`. Callbacks receive the frame clock’s timestamp, and their DOM changes are included in the same frame. [#171](https://github.com/bombshell-dev/ui/pull/171)
- 54d2b88: Support the CSS `background-color` property and pass it to the terminal as the element's or text run's cell background. `transparent`, the initial value, paints nothing.
- 6f1fb80: Support the CSS `cursor` property and pass it to the terminal as the element's pointer shape. The user-agent stylesheet gives links and clickable form controls a `pointer` cursor and disabled form controls `not-allowed`.
- 54d2b88: Draws `kbd` as a keycap by default: a filled label with a dim line below and to the right. Override it with inline styles.
- 8e843ba: Dispatch the terminal's own keyups instead of making them up. When the terminal supports the Kitty keyboard protocol, `main()` asks for event types, all keys as escape codes and associated text, and probes again to check which it honours. With all three, every keyup comes from the terminal and fires when the key is released; Shift+A still dispatches `A`, and modifiers such as Shift now dispatch their own keydown and keyup. Otherwise the request is withdrawn and a keyup follows each keydown as before. The request is popped before the terminal settings are restored.
- 27d86dd: Accept the terminal's system colors in `color`, `border-color`, and `text-decoration-color`: `canvas`, `canvastext`, and the `-ansi-*` palette keywords. They pass through to the terminal, so they follow its theme.
- f45eb31: Read keyboard input from `createUI`'s `input` stream while `main()` runs. Keys are parsed with `@bomb.sh/tty` and dispatched as trusted `keydown`/`keyup` events to the focused element, so Tab navigation and text editing now work from a real terminal. A TTY is put into raw mode and restored afterwards. An unhandled Ctrl+C ends `main()`; call `preventDefault()` on its `keydown` to keep running.
- 865b18f: Send the terminal capability probe from `detectTerminal` when `main()` starts and the input is a TTY. Replies for synchronized output, theme colors, color depth, and keyboard and graphics protocols update how frames are rendered.
- 9fa34cd: Size `createUI` from the output terminal's columns and rows instead of a fixed 80x24, and lay out again when the terminal resizes. An explicit `width` or `height` still pins that dimension.
- 54997c6: Support underlines with `text-decoration-line`, `text-decoration-style`, `text-decoration-color`, and the `text-decoration` shorthand. Underlines propagate to the text of descendants, as in browsers, and the user-agent stylesheet underlines links. Styles other than solid, and underline colors, show on terminals that support styled underlines. `overline`, `blink`, and a `text-decoration` thickness are accepted but not drawn yet.
- a4490cf: Adds `line-through` to `text-decoration-line` and the `text-decoration` shorthand, alone or with `underline`, and strikes through `s`, `strike`, and `del` (and underlines `u` and `ins`) by default. Adds the `thin` border width and the `double`, `dotted`, and `dashed` border styles. tty draws a thin side itself: the bottom as an underline in the border style and the top as an overline, neither taking layout space, and the left and right as one cell.
- c40cf97: Updates `@bomb.sh/tty` to 0.15.0. Translucent colors now blend with what is behind them, and thin left and right borders draw as `▏` and `▕` at the outer edge of their cell. The edge of a `kbd` keycap is translucent, so it follows an overridden background.
- f7f35de: Adds `on*` event handler properties, such as `onclick` and `oninput`, to elements, documents and windows, so frameworks that detect events by checking for these properties find them

### Patch Changes

- d207294: Fixes slow inserts and stack overflows in deeply nested trees, default selection of options in a disabled `optgroup`, and boolean attribute properties such as `readOnly` and `defaultChecked` keeping an old attribute value when set to `true`
- 688b78f: Updates `querySelector()`, `querySelectorAll()`, `matches()`, and the built-in stylesheet to match selectors with `@bomb.sh/css` instead of `css-select`. `:lang()` is not supported yet.
  
  Requires Node.js `^22.19.0 || >=24.15.0`, the versions `@bomb.sh/css`'s WebAssembly engine runs on.
- 80a8c6a: Add document fragment creation and child transfer during insertion, and support reading and replacing text content on elements and fragments.
- fa93c3a: Route DOM mutation notifications through the owning document. Detached attributes no longer request renders, and attached attributes notify their owning element's document even when created by another document.
- bd59818: Add document ID lookup in tree order and live tag-name collections with indexed own properties, covered by original upstream Web Platform Tests.
- ad20af5: Add inline style declarations with shared camelCase, dashed, and setProperty access, supported CSS value parsing, and change notifications.
- 9312bdb: Add Node.isConnected, Node.contains(), Document.createCDATASection(), Element.append(), and DocumentFragment.append().
- c72302d: Fixes nodes moved into another document keeping their old `ownerDocument`. Inserting a node from another document now adopts it and its descendants, so later changes render in the new document. `innerHTML` now parses into a separate document and adopts the result on insert.
- 019b344: Export Document, Element, and Text for applications that build terminal UI trees directly.
- 18a26a4: Apply element styles to terminal layout, spacing, borders, and colors, including default display modes and inherited foreground colors.
- 1334570: Fixes frames that could be written corrupted when input arrived while a frame was still being written to the terminal
- 1193b34: Clear focus when the focused element or one of its ancestors becomes inert through the property or attribute APIs.
- 5e6cba0: Keeps `fps()` pacing from halving the frame rate while program code blocks the event loop: a frame whose boundary passed while the loop was busy is now delivered at once instead of waiting for the next boundary. `FrameClock.next()` takes an optional `{ requestedAt }`, the time the frame was first asked for
- 6e009b5: Fixes elements without an interface of their own, such as `kbd`, `code`, and `section`, being created as `HTMLUnknownElement`. They are now plain `HTMLElement`s, as are elements with a valid custom element name.
- a1b818b: Fixes whitespace-only text between elements taking up cells in the layout. This also drops a lone space between elements, such as `{' '}` in JSX, so `<b>Name:</b> <i>Paul</i>` lays out as "Name:Paul". Use `&nbsp;` (`\u00a0`) where the space should stay.
- c8048ce: Updates the published package to a single bundled file
- d1fdb68: Updates `createUI` to detect terminal color support, so colors render as truecolor where supported and fall back to the 256- or 16-color palette elsewhere
- d1fdb68: Improves incremental rendering by replaying unchanged element subtrees with TTY 0.12.0. Solid borders without a `border-color` now draw in the terminal's default foreground instead of reserving empty space.
- b018e12: Updates the `innerHTML` and `outerHTML` getters to serialize with `@bomb.sh/html` instead of parse5, which also serializes processing instructions instead of throwing
- 407fb15: Improves `innerHTML` performance by skipping render notifications for nodes built before they are inserted
- 3481fbe: Improves rendering memory use by sharing default styles and reusing the computed style of unchanged elements
- c35d878: Improves the speed of building DOM nodes with `createElement` by about three times
- 4f42409: Updates `@bomb.sh/tty` to 0.14.1 and targets mouse input with the renderer's own hit test, so pointer events go to the box drawn on top. Also picks up tty's fix for text that could be measured at the wrong width.
