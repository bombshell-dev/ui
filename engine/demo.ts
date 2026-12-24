// A live TUI on the merged engine: one wasm module holds the tree, runs the cascade (with transitions and animations),
// and builds, lays out, paints and diffs every frame. Everything that moves is CSS: rows fade their highlight in and
// out, the detail drawer, toast and help fade, the sidebar indicator slides, and meters, the history chart and the
// progress bar grow with eighth-block edges. Text snaps to whole cells, so nothing slides a background under text.
//
//   node ui/engine/demo.ts [--rows 800]          from the spike root, in a real terminal
//   node ui/engine/demo.ts --frames 300          a scripted run, then the last screen as text
//
// Keys: ↑/↓ j/k move, PgUp/PgDn page, g/G top/bottom, enter details, f filter, b sidebar, t theme, space pause, ? help,
// q quit. Mouse: click a row or a filter, wheel scrolls, hover highlights.
//
// The terminal side is @bomb.sh/tty: detectTerminal() for the static capabilities and the probe, and its input parser
// for keys, mouse, and the probe replies (theme colors, color depth, sync output, pointer shapes) the engine folds in.
import { parseArgs } from 'node:util';
import { createEngine } from './test/engine.ts';
import { createInput, detectTerminal } from '../packages/ui/node_modules/@bomb.sh/tty/esm/mod.js';

const { values: args } = parseArgs({ options: { rows: { type: 'string', default: '800' }, frames: { type: 'string' } } });
const ROWS = Number(args.rows);
const tty = process.stdout.isTTY && !args.frames;
let W = (tty && process.stdout.columns) || 110;
let H = (tty && process.stdout.rows) || 32;

const CSS = `
:root { --fg: CanvasText; --dim: rgb(130 134 150); --accent: rgb(90 160 255); --accent-ink: rgb(8 12 24);
  --panel: rgb(0 0 0 / 35%); --hover: rgb(0 0 0 / 28%); --track: rgb(128 128 128 / 25%);
  color: var(--fg) }
.app.ember { --accent: rgb(255 140 80) }
.app.moss { --accent: rgb(120 210 130) }
.app.orchid { --accent: rgb(210 130 255) }
body { height: 100% }
.app { display: flex; flex-direction: column; height: 100% }

.header, .status { display: flex; padding: 0 1ch; background-color: var(--panel) }
.header { font-weight: bold }
.spin { width: 2ch; color: var(--accent); transition: color 300ms }
.title { flex: 1 }
.live { padding: 0 1ch; margin-right: 1ch; color: var(--accent-ink); background-color: rgb(200 60 70);
  animation: pulse 1400ms ease-in-out infinite }
@keyframes pulse { 50% { background-color: rgb(90 30 40) } }
.clock { color: var(--dim); font-weight: normal }

.main { display: flex; flex: 1; overflow: hidden; position: relative }
.side { position: relative; width: 16ch; flex-shrink: 0; overflow: hidden;
  transition: width 220ms ease-in-out }
.app.narrow .side { width: 0ch }
.group { padding-left: 2ch; white-space: nowrap; color: var(--dim); transition: color 200ms }
.group.on { color: var(--fg); font-weight: bold }
.group { cursor: pointer }
.group.hover { background-color: var(--hover); color: var(--fg) }
.ind { position: absolute; left: 0; width: 1ch; height: 1lh; top: 0; background-color: var(--accent);
  transition: top 180ms ease-out, background-color 300ms }
.side .label { padding-left: 1ch; margin-bottom: 1lh; color: var(--dim) }

.pane { flex: 1; display: flex; flex-direction: column; overflow: hidden }
.head { display: flex; flex-shrink: 0; color: var(--dim) }
.table { flex: 1; overflow: hidden; position: relative; background-color: rgb(0 0 0 / 22%); cursor: pointer }
.head .c { cursor: default }
.scroller { display: flex; flex-direction: column }
.row { display: flex; flex-shrink: 0; transition: background-color 160ms ease-out }
.row.hover { background-color: var(--hover) }
.row.sel { background-color: color-mix(in srgb, var(--accent) 35%, transparent) }
.row.sel > .name { font-weight: bold }
.row.hover > .name { text-decoration: underline }
.scroller.only-ok > .row.bad, .scroller.only-bad > .row:not(.bad) { display: none }
.c { padding: 0 1ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 0;
  transition: color 140ms }
.pid { width: 7ch; text-align: right; color: var(--dim) }
.name { flex: 1; width: 0 }
.state { width: 9ch }
.cpu { width: 7ch; text-align: right }
.ok { color: rgb(90 200 130) }
.bad .state { color: rgb(240 90 90); font-weight: bold }
.hot { color: rgb(250 190 70) }
.meter { display: flex; width: 12ch; height: 1lh; margin: 0 1ch 0 0; flex-shrink: 0; background-color: var(--track) }
.fill { width: calc(var(--v, 0) * 1%); background-color: var(--accent); transition: width 450ms ease-out, background-color 300ms }
.fill.hot { background-color: rgb(250 190 70) }

.drawer { position: absolute; top: 0; right: 0; bottom: 0; width: 40ch; z-index: 2; display: flex; flex-direction: column;
  padding: 0 2ch; background-color: Canvas; border-left: 1px solid var(--accent); pointer-events: none;
  opacity: 0; transition: opacity 200ms ease-out, border-left-color 300ms }
.drawer.open { opacity: 1; pointer-events: auto }
.drawer, .scrim, .header, .status { cursor: default }
.drawer .big { cursor: text }
.drawer .k { color: var(--dim) }
.drawer .big { font-weight: bold; margin: 1lh 0 }
.chart { display: flex; align-items: flex-end; height: 8lh; margin-top: 1lh; column-gap: 1ch; flex-shrink: 0 }
.bar { width: 1ch; height: calc(var(--h, 0) * 1%); background-color: var(--accent);
  transition: height 380ms ease-out, background-color 300ms }
.bar.hot { background-color: rgb(250 190 70) }

.toast { position: fixed; right: 2ch; bottom: 3lh; padding: 0 1ch; z-index: 5; color: var(--accent-ink);
  background-color: var(--accent); opacity: 0; pointer-events: none;
  transition: opacity 220ms, background-color 300ms }
.toast.show { opacity: 1 }

.scrim { display: none; position: fixed; inset: 0; z-index: 10; background-color: rgb(0 0 0 / 0.55) }
.scrim.show { display: block }
.help { position: absolute; inset: 0; margin: auto; width: 46ch; height: 13lh; padding: 1lh 2ch;
  background-color: Canvas; border: 1px solid var(--accent); animation: fade-in 200ms ease-out }
@keyframes fade-in { from { opacity: 0 } }
.help .h { font-weight: bold; margin-bottom: 1lh; color: var(--accent) }
.help .row { color: var(--fg) }
.help .key { width: 10ch; color: var(--accent) }

.bar-wrap { display: flex; height: 1lh; flex-shrink: 0; background-color: var(--track) }
.progress { width: calc(var(--p, 0) * 1%); background-color: var(--accent); transition: width 240ms linear, background-color 300ms }
.status .hint { flex-shrink: 0; white-space: nowrap; color: var(--dim) }
.status .stats { flex: 1; width: 0; margin-left: 2ch; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: right;
  color: var(--dim) }
@media (width < 76ch) { .side { display: none } .drawer { width: 30ch } }
`;

const e = await createEngine(W, H, undefined, [8, 16]);
e.doc.addStyleSheet(CSS);

const HTML = 'http://www.w3.org/1999/xhtml';
const attr = (n: string, v: string) => ({ name: n, namespace: null, prefix: null, localName: n, value: v });
const t = e.doc.tree;
let elements = 0;
const el = (p: number, cls: string) => {
	const x = t.createElement('div', HTML, cls ? [attr('class', cls)] : []);
	t.insert(p, x, null);
	elements++;
	return x;
};
const tx = (p: number, d: string) => {
	const x = t.createText(d);
	t.insert(p, x, null);
	return x;
};
const cls = (n: number, c: string) => t.setAttribute(n, attr('class', c));
const style = (n: number, s: string) => t.setAttribute(n, attr('style', s));

// ---- Tree ----

const NAMES = ['api-gateway', 'auth', 'billing-worker', 'search-indexer', 'mailer', 'thumbnailer', 'scheduler',
	'cache-warmer', 'ingest', 'metrics-exporter', 'websocket-hub', 'pdf-render'];
const html = el(0, '');
const app = el(html, 'app');
const header = el(app, 'header');
const spin = tx(el(header, 'spin'), '⠋');
tx(el(header, 'title'), 'zena-engine · tree, cascade, layout, paint and diff in one wasm module');
tx(el(header, 'live'), 'LIVE');
const clock = tx(el(header, 'clock'), '');
const main = el(app, 'main');

const side = el(main, 'side');
tx(el(side, 'label'), 'FILTER');
const FILTERS = [['All', ''], ['Running', 'only-ok'], ['Failed', 'only-bad']] as const;
const groupEls = FILTERS.map(([label], i) => {
	const g = el(side, i === 0 ? 'group on' : 'group');
	tx(g, label);
	return g;
});
const ind = el(side, 'ind');

const pane = el(main, 'pane');
const head = el(pane, 'head');
for (const [c, s] of [['pid', 'PID'], ['name', 'NAME'], ['state', 'STATE'], ['cpu', 'CPU%']]) tx(el(head, `c ${c}`), s!);
tx(el(head, 'meter-h'), ' LOAD');
const table = el(pane, 'table');
const scroller = el(table, 'scroller');

interface Row { el: number; cpuEl: number; cpuText: number; fill: number; bad: boolean; name: string; pid: number; history: number[]; cpu: number }
const rows: Row[] = [];
const rowOf = new Map<number, number>();
for (let i = 0; i < ROWS; i++) {
	const bad = i % 11 === 5;
	const r = el(scroller, bad ? 'row bad' : 'row');
	const name = `${NAMES[i % NAMES.length]}-${Math.floor(i / NAMES.length)} --port ${8000 + i}`;
	const pid = 4000 + i * 7;
	const cells = [el(r, 'c pid'), el(r, 'c name'), el(r, 'c state'), el(r, 'c cpu')];
	tx(cells[0]!, String(pid));
	tx(cells[1]!, name);
	tx(cells[2]!, bad ? 'failed' : 'running');
	const cpuText = tx(cells[3]!, '0.0');
	const meter = el(r, 'meter');
	const fill = el(meter, 'fill');
	for (const n of [r, ...cells, meter, fill]) rowOf.set(n, i);
	rows.push({ el: r, cpuEl: cells[3]!, cpuText, fill, bad, name, pid, history: Array(24).fill(0), cpu: 0 });
}

const drawer = el(main, 'drawer');
const dName = tx(el(drawer, 'big'), '');
const dPid = tx(el(drawer, 'k'), '');
const dState = tx(el(drawer, 'k'), '');
tx(el(drawer, 'k'), ' ');
tx(el(drawer, ''), 'CPU, last 24 samples');
const chart = el(drawer, 'chart');
const bars = Array.from({ length: 24 }, () => el(chart, 'bar'));
const dNow = tx(el(drawer, 'k'), '');

const barWrap = el(app, 'bar-wrap');
const progress = el(barWrap, 'progress');
const status = el(app, 'status');
tx(el(status, 'hint'), '↑↓ move  ⏎ details  f filter  b sidebar  t theme  ? help  q quit');
const stats = tx(el(status, 'stats'), '');

const toast = el(app, 'toast');
const toastText = tx(toast, '');
const scrim = el(app, 'scrim');
const help = el(scrim, 'help');
tx(el(help, 'h'), 'zena-engine demo');
for (const [k, v] of [['↑ ↓  j k', 'move the selection'], ['PgUp PgDn', 'page'], ['g  G', 'first, last'],
	['enter', 'toggle the detail drawer'], ['f', 'cycle the filter'], ['b', 'collapse the sidebar'], ['t', 'cycle the theme'],
	['space', 'pause the updates'], ['mouse', 'click, wheel, hover'], ['q', 'quit']]) {
	const r = el(help, 'row');
	tx(el(r, 'key'), k!);
	tx(r, v!);
}

// ---- State ----

const THEMES = ['', 'ember', 'moss', 'orchid'];
let theme = 0;
let narrow = false;
let filter = 0;
let visible = rows.map((_, i) => i);
let pos = 0;
let scroll = 0;
let drawerOpen = false;
let helpOpen = false;
let paused = false;
let hovered = -1;
let hoveredGroup = -1;
let toastUntil = 0;
let clockNow = 0;

const appClass = () => cls(app, ['app', THEMES[theme], narrow ? 'narrow' : ''].filter(Boolean).join(' '));
const viewRows = () => Math.max(1, H - 4);
const selected = () => visible[pos] ?? 0;

function say(msg: string) {
	t.setData(toastText, msg);
	cls(toast, 'toast show');
	toastUntil = clockNow + 1600;
}

function showDetails() {
	const r = rows[selected()]!;
	t.setData(dName, r.name);
	t.setData(dPid, `pid ${r.pid}`);
	t.setData(dState, r.bad ? 'state failed' : 'state running');
	r.history.forEach((v, i) => {
		style(bars[i]!, `--h: ${v.toFixed(1)}`);
		cls(bars[i]!, v > 85 ? 'bar hot' : 'bar');
	});
	t.setData(dNow, `now ${r.cpu.toFixed(1)}%`);
}

function select(next: number) {
	const prev = selected();
	pos = Math.max(0, Math.min(visible.length - 1, next));
	const cur = selected();
	if (prev !== cur) {
		cls(rows[prev]!.el, rows[prev]!.bad ? 'row bad' : 'row');
		cls(rows[cur]!.el, rows[cur]!.bad ? 'row bad sel' : 'row sel');
	}
	const vis = viewRows();
	let s = scroll;
	if (pos < s) s = pos;
	if (pos >= s + vis) s = pos - vis + 1;
	if (s !== scroll) {
		scroll = s;
		style(scroller, `translate: 0 ${-scroll}lh`);
	}
	if (drawerOpen) showDetails();
}

function setFilter(f: number) {
	const keep = selected();
	cls(groupEls[filter]!, filter === hoveredGroup ? 'group hover' : 'group');
	filter = f;
	cls(groupEls[filter]!, 'group on');
	style(ind, `top: ${filter + 2}lh`);
	cls(scroller, ['scroller', FILTERS[filter]![1]].filter(Boolean).join(' '));
	visible = rows.map((_, i) => i).filter((i) => (filter === 0 ? true : filter === 1 ? !rows[i]!.bad : rows[i]!.bad));
	const at = visible.indexOf(keep);
	cls(rows[keep]!.el, rows[keep]!.bad ? 'row bad' : 'row');
	pos = at >= 0 ? at : 0;
	cls(rows[selected()]!.el, rows[selected()]!.bad ? 'row bad sel' : 'row sel');
	scroll = Math.max(0, Math.min(pos, visible.length - viewRows()));
	style(scroller, `translate: 0 ${-scroll}lh`);
	say(`filter: ${FILTERS[filter]![0]} (${visible.length})`);
}

function hover(row: number, group: number) {
	if (row !== hovered) {
		if (hovered >= 0) cls(rows[hovered]!.el, `row${rows[hovered]!.bad ? ' bad' : ''}${hovered === selected() ? ' sel' : ''}`);
		hovered = row;
		if (row >= 0) cls(rows[row]!.el, `row${rows[row]!.bad ? ' bad' : ''}${row === selected() ? ' sel' : ''} hover`);
	}
	if (group !== hoveredGroup) {
		if (hoveredGroup >= 0) cls(groupEls[hoveredGroup]!, hoveredGroup === filter ? 'group on' : 'group');
		hoveredGroup = group;
		if (group >= 0) cls(groupEls[group]!, `group${group === filter ? ' on' : ''} hover`);
	}
}

const actions: Record<string, () => void> = {
	up: () => select(pos - 1),
	down: () => select(pos + 1),
	pgup: () => select(pos - viewRows()),
	pgdn: () => select(pos + viewRows()),
	top: () => select(0),
	bottom: () => select(visible.length - 1),
	details: () => {
		drawerOpen = !drawerOpen;
		cls(drawer, drawerOpen ? 'drawer open' : 'drawer');
		if (drawerOpen) showDetails();
	},
	filter: () => setFilter((filter + 1) % FILTERS.length),
	sidebar: () => {
		narrow = !narrow;
		appClass();
	},
	theme: () => {
		theme = (theme + 1) % THEMES.length;
		appClass();
		say(`theme: ${THEMES[theme] || 'tide'}`);
	},
	pause: () => {
		paused = !paused;
		say(paused ? 'updates paused' : 'updates resumed');
	},
	help: () => {
		helpOpen = !helpOpen;
		cls(scrim, helpOpen ? 'scrim show' : 'scrim');
	},
};

select(0);
style(ind, 'top: 2lh');

// ---- Frames ----

const out = (b: Uint8Array) => {
	if (tty && b.length) process.stdout.write(b);
};
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const times: number[] = [];
let bytesTotal = 0;
let frames = 0;
let lastStats = 0;
let tick = 0;
let progressV = 0;
let styledTotal = 0;

function sample(i: number) {
	const r = rows[i]!;
	const v = Math.max(0, Math.min(100, (Math.sin(tick / 23 + i * 1.7) * 0.5 + 0.5) * 100 + (Math.sin(tick / 5 + i) * 12)));
	r.cpu = v;
	r.history.push(v);
	r.history.shift();
	t.setData(r.cpuText, v.toFixed(1));
	cls(r.cpuEl, v > 85 ? 'c cpu hot' : 'c cpu');
	style(r.fill, `--v: ${v.toFixed(1)}`);
	cls(r.fill, v > 85 ? 'fill hot' : 'fill');
	if (drawerOpen && i === selected()) showDetails();
}

function step(now: number) {
	tick++;
	clockNow = now;
	if (tick % 5 === 0) t.setData(spin, SPIN[(tick / 5) % SPIN.length]!);
	if (!paused && tick % 2 === 0) {
		// The visible rows (and one far away) take turns sampling, a few per frame.
		const first = scroll;
		for (let k = 0; k < 3; k++) sample(visible[Math.min(visible.length - 1, first + ((tick * 7 + k * 5) % viewRows()))] ?? 0);
		sample(visible[(tick * 13) % visible.length] ?? 0);
		if (tick % 6 === 0) sample(selected());
		if (tick % 8 === 0) {
			progressV = (progressV + 3.7) % 100;
			style(progress, `--p: ${progressV.toFixed(1)}`);
		}
	}
	if (toastUntil && now > toastUntil) {
		toastUntil = 0;
		cls(toast, 'toast');
	}
	if (now - lastStats > 250) {
		lastStats = now;
		const sorted = times.toSorted((a, b) => a - b);
		const p50 = sorted[Math.floor(sorted.length / 2)] ?? 0;
		const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
		t.setData(stats, `${elements} elements · frame p50 ${p50.toFixed(2)} ms p95 ${p95.toFixed(2)} ms · ${Math.round(bytesTotal / Math.max(1, frames))} B/frame`);
		const d = new Date(1_765_000_000_000 + now);
		t.setData(clock, ` ${d.toISOString().slice(11, 19)}`);
		times.length = 0;
		bytesTotal = 0;
		frames = 0;
	}
	const t0 = performance.now();
	const b = e.frame(now);
	times.push(performance.now() - t0);
	styledTotal += e.x.effectStats(4, 0);
	bytesTotal += b.length;
	frames++;
	out(b);
}

// ---- Input ----

// detail: the button, or the wheel's direction.
function onMouse(type: string, detail: string, x: number, y: number) {
	e.x.pointer(x, y);
	const node = e.x.hit(x, y);
	let row = rowOf.get(node) ?? -1;
	// Boxes are in px, the pointer in cells.
	const cells = (n: number) => ({ x: e.x.boxX(n) / 8, y: e.x.boxY(n) / 16, w: e.x.boxW(n) / 8, h: e.x.boxH(n) / 16 });
	const { x: tableX, y: tableY, w: tableW, h: tableH } = cells(table);
	if (row < 0 && y >= tableY && y < tableY + tableH && x >= tableX && x < tableX + tableW) {
		row = visible[scroll + (y - Math.round(tableY))] ?? -1;
	}
	if (drawerOpen && x >= cells(drawer).x) row = -1;
	const group = groupEls.findIndex((g) => g === node || (y === Math.round(cells(g).y) && x < cells(g).x + cells(g).w));
	if (type === 'wheel') return select(pos + (detail === 'up' ? -3 : 3));
	if (type === 'mousemove') return hover(row, group);
	if (type === 'mousedown' && detail === 'left') {
		if (helpOpen) return actions.help!();
		if (group >= 0) return setFilter(group);
		if (row >= 0) {
			const at = visible.indexOf(row);
			if (at === pos && !drawerOpen) return actions.details!();
			return select(at);
		}
	}
}

const KEYS: Record<string, string> = {
	ArrowUp: 'up', k: 'up', ArrowDown: 'down', j: 'down', PageUp: 'pgup', PageDown: 'pgdn', g: 'top', G: 'bottom',
	Enter: 'details', f: 'filter', b: 'sidebar', t: 'theme', ' ': 'pause', '?': 'help',
};

function onKey(ev: { code: string; key: string; text?: string; ctrl?: true }) {
	const ch = ev.text ?? ev.key;
	if (ch === 'q' || (ev.ctrl && ev.key === 'c')) process.exit(0);
	if (ev.code === 'Escape') return helpOpen && actions.help!();
	const a = KEYS[ev.code] ?? KEYS[ch];
	if (a) actions[a]!();
}

if (!tty) {
	// Headless: a scripted session (selection, scrolling, drawer, filter, theme, help), then the last screen as text.
	const n = Number(args.frames ?? 300);
	const script: Record<number, string> = { 20: 'down', 30: 'down', 40: 'pgdn', 60: 'details', 90: 'down', 120: 'theme',
		150: 'filter', 180: 'sidebar' };
	let now = 0;
	for (let i = 0; i < n; i++) {
		const a = script[i];
		if (a) actions[a]!();
		now += 16;
		step(now);
	}
	console.log(e.grid());
	if (process.env.STATS) console.log('styled per frame', (styledTotal / n).toFixed(1));
	if (process.env.STATS) console.log('effects: slots', e.x.effectStats(0, 0), 'live', e.x.effectStats(1, 0), 'most on one node', e.x.effectStats(2, elements + 64), 'log', e.x.effectStats(3, 0));
	process.exit(0);
}

const info = await detectTerminal();
e.capabilities(info.capabilities);
const input = await createInput({ terminfo: info });
e.title('procs · zena engine');
const MOUSE_ON = '\x1b[?1003h\x1b[?1006h';
const MOUSE_OFF = '\x1b[?1003l\x1b[?1006l';
process.stdout.write(`\x1b[?1049h\x1b[?25l\x1b[2J${MOUSE_ON}`);
process.stdout.write(info.probe);
process.on('exit', () => {
	e.x.pointer(-1, -1);
	e.title(null);
	process.stdout.write(e.frame(clockNow + 16));
	process.stdout.write(`${MOUSE_OFF}\x1b[0m\x1b[?25h\x1b[?1049l`);
	process.stdin.setRawMode?.(false);
});
let escTimer: ReturnType<typeof setTimeout> | undefined;
function scan(bytes?: Uint8Array) {
	clearTimeout(escTimer);
	const { events, pending } = input.scan(bytes);
	e.update(events);
	for (const ev of events) {
		if (ev.type === 'keydown' || ev.type === 'keyrepeat') onKey(ev);
		else if (ev.type === 'mousedown' || ev.type === 'mouseup' || ev.type === 'mousemove') {
			onMouse(ev.type, ev.button, ev.x, ev.y);
		} else if (ev.type === 'wheel') onMouse('wheel', ev.direction, ev.x, ev.y);
	}
	if (pending) escTimer = setTimeout(() => scan(), pending.delay);
}
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.on('data', (d: Buffer) => scan(new Uint8Array(d)));
process.stdout.on('resize', () => {
	W = process.stdout.columns || W;
	H = process.stdout.rows || H;
	process.stdout.write('\x1b[2J');
	e.resize(W, H);
	e.x.redraw();
	select(pos);
});
setInterval(() => step(performance.now()), 16);
