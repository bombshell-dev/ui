# UI render benchmarks

Run the full Vitest `createUI` frame benchmark matrix with:

```sh
pnpm bench
```

The same command runs in CodSpeed on pushes to `main` and pull requests. CI uses
walltime for elapsed time, including async frame output, then runs the benchmarks
again with memory tracking to report allocations and peak memory.

`createUI()` and fixture construction are outside the timed
sample. The initial-render comparison measures starting `ui.main()` through the first
frame's output callback, after the terminal setup write. Each update workload compares
six tree shapes at 100, 500, 1,000, and 1,500 component elements:

- **Grass:** one root with all components as direct children.
- **Bamboo:** a single deep component chain.
- **Bush:** a broad shape that branches into up to two children at each step.
- **Evergreen:** a strong central trunk with side branches along its length.
- **Maple:** one trunk, four main branches, sixteen smaller branches, then leaves
  distributed across those branches.
- **Sequoia:** a trunk chain containing three quarters of the components, with a
  branching crown of four main branches, sixteen smaller branches, and leaves.

Each component also has a text leaf. Update workloads are:
- one value update
- 100 batched value updates
- adding one component, 
- and adding a 100-component subtree.

New components and their text nodes are constructed inside the timed mutation,
not during fixture setup to mimic that work being done in a normal TUI setup. 
Measurements are not written to a terminal and do not include that timing.

The 80×24 viewport gives TTY a 3,840-element capacity. The largest case, including
the 100-component insertion and its text leaves, stays below that limit. Fixtures
are recreated for each sample so insertion workloads do not grow without bound.

## DOM operation benchmarks

`dom.bench.ts` measures node insertion, removal, moves, and change notification
without the `createUI` loop. Each case runs at 10, 100, and 1,000 rows of:

```html
<div class="row r0" id="row-0"><span class="label">item 0</span><span data-v="0">value <b>0</b></span></div>
```

The document's notify callback is a real `RenderApi`, as in `createUI`. Setup
builds the fixture, then swaps in a fresh `RenderApi`, so each timed operation
starts from an empty change set, as it would right after a rendered frame.

**DOM operations** time only the DOM calls and the notifications they trigger:

- setting `innerHTML` on a connected element
- building rows into a fragment, then inserting it
- building rows in place: append an empty row to a connected parent, then fill it
- keyed reverse: `insertBefore` each existing row within the same parent
- moving every row to another connected parent
- moving every row out to a fragment and back
- removing every row
- removing the rows' parent, updating every row while detached, then reinserting it
- attribute and text updates on every connected row
- 1,000 `isConnected` reads on a node nested one level per row

**Full frame** cases time the mutation, the notified change set reaching the
render loop, `Layout#layout({ changes, info })`, and `term.render`. Setup renders
and drains the first frame, so the timed frame is incremental. The terminal is
120 columns wide and tall enough to keep every row on screen. The mutations are:

- removing and reinserting the unchanged rows' parent
- updating one row while its parent is detached, then reinserting it
- moving the rows' parent into a sibling connected parent
- keyed reverse
- updating one row while connected

Fixtures are rebuilt for every sample, so these benchmarks use a fixed 200
samples instead of a time budget.
