# UI benchmarks

Build `@clack/ui` and run every benchmark with:

```sh
pnpm bench
```

The same command runs in CodSpeed on pushes to `main` and pull requests. CI uses
walltime for elapsed time, including async frame output, then runs the benchmarks
again with memory tracking to report allocations and peak memory.

## Cold start

`startup.bench.ts` spawns a fresh Node process for each tier and measures what a
CLI pays before its first frame. Each tier is one fixture in `startup/`:

| Tier | Loads |
| --- | --- |
| `node` | An empty process, the baseline for every other tier. |
| `tty` | `@bomb.sh/tty` and an 80×24 `createTerm()`. |
| `@clack/ui import` | The built `@clack/ui` entry point. |
| `@clack/ui first frame` | `createUI()`, a 100-row tree built with DOM calls, and its first frame. |
| `preact first frame` | The same 100 rows rendered by Preact into the document. |

Fixtures are plain `.mjs` that import the built package, because loading `.ts`
through Node's type stripping adds its own memory and startup time. Each fixture
prints its time since process start and peak RSS. The benchmark prints the
medians as a table and fails when a tier's peak RSS above the `node` tier
exceeds its `rssBudgetMB`.

Add a framework tier when its DOM profile renders, and a tier for each opt-in
entry point (such as parsing or custom elements) when it lands.

# Render benchmarks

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
