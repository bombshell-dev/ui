// Frame cost to terminal bytes: today's stack (@bomb.sh/css's JS host + packedStyle → @bomb.sh/tty ops → Clay layout
// and diff) against the merged engine (one wasm module: cascade, build, layout, paint, diff). The tree is css's
// scripts/frame.ts TUI with its grid table rewritten as flex rows, and every cell given text.
//
//   node ../ui/engine/test/bench-frame.ts [--rows 200] [--runs 3] [--picture]     (run from the css spike dir)
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
	options: {
		rows: { type: 'string', default: '200' },
		runs: { type: 'string', default: '3' },
		worker: { type: 'string' },
		picture: { type: 'boolean', default: false },
	},
});

const ROWS = Number(args.rows);
const W = 120;
const H = 40;
const HTML = 'http://www.w3.org/1999/xhtml';
// The built @bomb.sh/tty to compare with (0.13.0: later versions reject the ops this packs), and its source for --picture.
const TTY = process.env.TTY_ESM ?? new URL('../../packages/ui/node_modules/@bomb.sh/tty/esm', import.meta.url).pathname;
const TTY_SRC = process.env.TTY_SRC;

const CSS = `
:root { --fg: rgb(220 220 220); --accent: rgb(80 160 255); --pad: 1px; color: var(--fg) }
body { height: 100% }
.app { display: flex; flex-direction: column; width: 100%; height: 100% }
.header, .status { display: flex; padding: 0 var(--pad); background-color: rgb(30 30 40); font-weight: bold }
.main { display: flex; flex: 1; overflow: hidden }
.sidebar { display: flex; flex-direction: column; width: 20%; border-right: 1px solid rgb(60 60 60) }
.sidebar .item { padding-left: 1px; color: color-mix(in srgb, var(--fg) 70%, black) }
.sidebar .item.active { color: var(--accent); font-weight: bold }
.table { flex: 1; display: flex; flex-direction: column; overflow: hidden }
.row { display: flex; flex-shrink: 0 }
.row:nth-child(even) > .cell { background-color: rgb(25 25 30) }
.row.selected > .cell { background-color: var(--accent); color: black; transition: background-color 150ms ease-out }
.row.hover > .cell { text-decoration: underline }
.cell { padding: 0 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 0 }
.cell.id { width: 8px; text-align: right }
.cell.name { flex: 1; width: 0 }
.cell.state { width: 10px }
.cell.num { width: 6px; text-align: right }
.cell.ok { color: rgb(80 200 120) }
.cell.bad { color: rgb(230 80 80) }
.spinner { animation: spin 800ms linear infinite; width: 2px }
@keyframes spin { from { opacity: 0.3 } to { opacity: 1 } }
.progress { width: calc(var(--p, 0) * 1%); background-color: var(--accent); transition: width 200ms }
@media (width < 60px) { .sidebar { display: none } }
`;

interface Scenario {
	p50: number;
	p95: number;
	max: number;
	bytes: number;
}
interface Result {
	elements: number;
	coldMs: number;
	scenarios: Record<string, Scenario>;
	picture?: string;
}

// One frame of a stack: mutate the tree, then produce the terminal's bytes.
interface Stack {
	doc: any;
	frame(now: number): Uint8Array;
	resize(w: number, h: number): void;
}

const attr = (localName: string, value: string) => ({
	name: localName,
	namespace: null,
	prefix: null,
	localName,
	value,
});

interface Tree {
	rows: number[];
	nums: number[];
	progress: number;
	elements: number;
	// Element children (ids) and text children, in order, for today's op walk: [kind, id].
	kids: Map<number, [0 | 1, number][]>;
	texts: Map<number, string>;
	root: number;
}

function buildTree(doc: any): Tree {
	const kids = new Map<number, [0 | 1, number][]>();
	const texts = new Map<number, string>();
	let elements = 0;
	const push = (parent: number, k: 0 | 1, id: number) => {
		if (!kids.has(parent)) kids.set(parent, []);
		kids.get(parent)!.push([k, id]);
	};
	const el = (parent: number, cls: string) => {
		const e = doc.tree.createElement('div', HTML, cls ? [attr('class', cls)] : []);
		doc.tree.insert(parent, e, null);
		push(parent, 0, e);
		elements++;
		return e;
	};
	const tx = (parent: number, data: string) => {
		const t = doc.tree.createText(data);
		doc.tree.insert(parent, t, null);
		push(parent, 1, t);
		texts.set(t, data);
		return t;
	};
	const html = el(0, '');
	const body = el(html, 'app');
	const header = el(body, 'header');
	tx(el(header, 'spinner'), '◐');
	tx(header, 'Processes');
	const main = el(body, 'main');
	const side = el(main, 'sidebar');
	for (let i = 0; i < 20; i++) tx(el(side, i === 0 ? 'item active' : 'item'), `Group ${i}`);
	const table = el(main, 'table');
	const rows: number[] = [];
	const nums: number[] = [];
	for (let i = 0; i < ROWS; i++) {
		const r = el(table, 'row');
		rows.push(r);
		tx(el(r, 'cell id'), String(1000 + i));
		tx(el(r, 'cell name'), `worker-${i} handling a fairly long queue name`);
		tx(el(r, i % 7 ? 'cell state ok' : 'cell state bad'), i % 7 ? 'running' : 'failed');
		nums.push(tx(el(r, 'cell num'), String((i * 37) % 100)));
	}
	const status = el(body, 'status');
	const progress = el(status, 'progress');
	tx(progress, ' ');
	return { rows, nums, progress, elements, kids, texts, root: html };
}

async function todayStack(): Promise<{ stack: Stack; tree: Tree }> {
	const { StyleDocument, Dirty } = await import(`${process.cwd()}/src/index.ts`);
	const { createTermNative, POINTER_ABSENT } = await import(`${TTY}/term-native.js`);
	const doc = new StyleDocument({ environment: { width: W, height: H } });
	doc.addStyleSheet(CSS);
	const tree = buildTree(doc);
	const native = await createTermNative(W, H, {
		syncOutput: false,
		pointerShape: false,
		colors: 16777216,
		trueColor: true,
	});
	const packed = new Map<number, Uint8Array>();
	const enc = new TextEncoder();
	const ids = new Map<number, Uint8Array>();
	let w = W;
	let h = H;
	const stack: Stack = {
		doc,
		frame(now) {
			doc.setTime(now);
			for (const n of doc.update() as number[]) {
				packed.set(n, doc.packedStyle(n));
				doc.tree.clearDirty(n, Dirty.Build);
			}
			// The immediate-mode op stream: every element and text, every frame.
			const mem = native.memory.buffer;
			const view = new DataView(mem);
			const bytes = new Uint8Array(mem);
			let o = native.opsBuf;
			const str = (b: Uint8Array) => {
				view.setUint32(o, b.length, true);
				bytes.set(b, o + 4);
				o += 4 + Math.ceil(b.length / 4) * 4;
			};
			const walk = (e: number) => {
				view.setUint32(o, 0x02, true);
				o += 4;
				let id = ids.get(e);
				if (!id) ids.set(e, (id = enc.encode(`e${e}`)));
				str(id);
				const p = packed.get(e)!;
				bytes.set(p, o);
				o += p.length;
				for (const [k, c] of tree.kids.get(e) ?? []) {
					if (k === 0) walk(c);
					else {
						view.setUint32(o, 0x03, true);
						view.setUint32(o + 4, 0x800, true);
						view.setUint32(o + 8, 0x40000000, true);
						view.setUint32(o + 12, 1 | (0x80 << 24), true);
						view.setUint32(o + 16, 0xffffffff, true);
						o += 20;
						str(enc.encode(tree.texts.get(c)!));
					}
				}
				view.setUint32(o, 0x04, true);
				o += 4;
			};
			walk(tree.root);
			native.reduce(
				native.statePtr,
				native.opsBuf,
				(o - native.opsBuf) / 4,
				0,
				1,
				0,
				0,
				0,
				POINTER_ABSENT,
			);
			return new Uint8Array(
				native.memory.buffer,
				native.output(native.statePtr),
				native.length(native.statePtr),
			);
		},
		resize(nw, nh) {
			w = nw;
			h = nh;
			doc.setEnvironment({ width: nw, height: nh });
			native.update(nw, nh);
		},
	};
	void w;
	void h;
	return { stack, tree };
}

async function mergedStack(): Promise<{ stack: Stack; tree: Tree }> {
	const { createEngine } = await import('./engine.ts');
	const e = await createEngine(W, H);
	e.doc.addStyleSheet(CSS);
	const tree = buildTree(e.doc);
	const stack: Stack = {
		doc: e.doc,
		frame(now) {
			return e.frame(now);
		},
		resize(nw, nh) {
			e.resize(nw, nh);
		},
	};
	return { stack, tree };
}

async function worker(kind: string): Promise<Result> {
	const tb = performance.now();
	const { stack, tree } = kind === 'today' ? await todayStack() : await mergedStack();
	const first = stack.frame(0);
	const coldMs = performance.now() - tb;
	let picture: string | undefined;
	if (args.picture) {
		const { print } = await import(`${TTY_SRC}/test/print.ts`);
		picture = print(new TextDecoder().decode(first), W, H);
	}
	const { doc, rows, progress } = { doc: stack.doc, ...tree };
	const scenarios: Result['scenarios'] = {};
	let now = 0;
	const run = (name: string, frames: number, step: (i: number) => void) => {
		now += 10_000;
		stack.frame(now);
		const times: number[] = [];
		let bytes = 0;
		for (let i = 0; i < frames; i++) {
			now += 16;
			const t = performance.now();
			step(i);
			bytes += stack.frame(now).length;
			times.push(performance.now() - t);
		}
		const sorted = times.toSorted((a, b) => a - b);
		const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
		scenarios[name] = { p50: at(0.5), p95: at(0.95), max: sorted.at(-1)!, bytes: bytes / frames };
	};
	const swap = (i: number, cls: string) => {
		doc.tree.setAttribute(rows[(i + 9) % 10]!, attr('class', 'row'));
		doc.tree.setAttribute(rows[i % 10]!, attr('class', `row ${cls}`));
	};
	run('idle', 120, () => {});
	run('select', 120, (i) => swap(i, 'selected'));
	run('hover', 120, (i) => swap(i, 'hover'));
	run('progress', 120, (i) => doc.tree.setAttribute(progress, attr('style', `--p: ${i % 100}`)));
	run('text', 120, (i) => {
		const n = tree.nums[i % 10]!;
		const v = String(i % 100);
		doc.tree.setData(n, v);
		tree.texts.set(n, v);
	});
	run('resize', 30, (i) => stack.resize(i % 2 ? 50 : W, H));
	return { elements: tree.elements, coldMs, scenarios, picture };
}

if (args.worker) {
	console.info(JSON.stringify(await worker(args.worker)));
} else {
	const kinds = ['today', 'merged'];
	const results = new Map<string, Result[]>(kinds.map((k) => [k, []]));
	for (let r = 0; r < Number(args.runs); r++) {
		for (const k of kinds) {
			const out = execFileSync(
				process.execPath,
				[
					import.meta.filename,
					'--worker',
					k,
					'--rows',
					args.rows!,
					...(args.picture && r === 0 ? ['--picture'] : []),
				],
				{ encoding: 'utf8', maxBuffer: 1 << 26 },
			);
			results.get(k)!.push(JSON.parse(out.trim().split('\n').at(-1)!) as Result);
		}
	}
	const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]!;
	for (const [k, rs] of results) {
		if (rs[0]!.picture) console.info(`--- ${k}\n${rs[0]!.picture}`);
	}
	console.info(`rows ${ROWS}, elements ${results.get('today')![0]!.elements}, ${W}×${H}, median of ${args.runs}`);
	console.info('scenario  | today p50/p95 ms   | merged p50/p95 ms  | bytes today/merged');
	const names = Object.keys(results.get('today')![0]!.scenarios);
	const cold = (k: string) => median(results.get(k)!.map((r) => r.coldMs)).toFixed(1);
	console.info(`cold      | ${cold('today').padStart(18)} | ${cold('merged').padStart(18)} |`);
	for (const s of names) {
		const f = (k: string) => {
			const rs = results.get(k)!;
			const p50 = median(rs.map((r) => r.scenarios[s]!.p50));
			const p95 = median(rs.map((r) => r.scenarios[s]!.p95));
			return `${p50.toFixed(3)} / ${p95.toFixed(3)}`.padStart(18);
		};
		const b = (k: string) => Math.round(median(results.get(k)!.map((r) => r.scenarios[s]!.bytes)));
		console.info(`${s.padEnd(9)} | ${f('today')} | ${f('merged')} | ${b('today')}/${b('merged')}`);
	}
}
