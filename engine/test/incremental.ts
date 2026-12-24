// Incremental Build/Layout/Paint against a full pass: after each scenario step, a forced full rebuild must emit no
// bytes (the incremental back buffer already matched), and the accumulated terminal stream must print the grid.
import { createEngine } from './engine.ts';

const W = 60;
const H = 16;
// A terminal's cell grid: CUP moves, SGR is ignored, a wide character takes two cells, and writing over either half
// of one blanks the other.
const wide = (c: number) =>
	(c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) ||
	(c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) ||
	(c >= 0xffe0 && c <= 0xffe6) || c >= 0x20000;
function print(ansi: string, w: number, h: number): string {
	const g: string[][] = Array.from({ length: h }, () => Array(w).fill(' '));
	let x = 0;
	let y = 0;
	const put = (cx: number, s: string) => {
		const row = g[y]!;
		if (row[cx] === '') row[cx - 1] = ' ';
		if (cx + 1 < w && row[cx + 1] === '' && row[cx] !== ' ' && wide(row[cx]!.codePointAt(0)!)) row[cx + 1] = ' ';
		row[cx] = s;
	};
	for (let i = 0; i < ansi.length; ) {
		if (ansi[i] === '\x1b' && ansi[i + 1] === '[') {
			let j = i + 2;
			while (/[0-9;?]/.test(ansi[j]!)) j++;
			if (ansi[j] === 'H') {
				const [r, c] = ansi.slice(i + 2, j).split(';');
				y = (parseInt(r!) || 1) - 1;
				x = (parseInt(c!) || 1) - 1;
			}
			i = j + 1;
			continue;
		}
		const cp = ansi.codePointAt(i)!;
		const ch = String.fromCodePoint(cp);
		i += ch.length;
		if (y < 0 || y >= h || x >= w) { x++; continue; }
		put(x, ch);
		if (wide(cp) && x + 1 < w) {
			put(x + 1, ' ');
			g[y]![x + 1] = '';
			x += 2;
		} else x++;
	}
	return g.map((r) => r.join('')).join('\n');
}
const e = await createEngine(W, H);
e.doc.addStyleSheet(`
body { height: 100% }
.app { display: flex; flex-direction: column; height: 100% }
.header { display: flex; background-color: rgb(30 30 40) }
.spinner { animation: spin 800ms linear infinite; width: 2px }
@keyframes spin { from { opacity: 0.3 } to { opacity: 1 } }
.main { display: flex; flex: 1; overflow: hidden }
.side { width: 12px; border-right: 1px solid gray }
.table { flex: 1; display: flex; flex-direction: column; overflow: hidden }
.row { display: flex; flex-shrink: 0 }
.row:nth-child(even) > .cell { background-color: rgb(25 25 30) }
.row.sel > .cell { background-color: rgb(80 160 255); color: black }
.row.hover > .cell { text-decoration: underline }
.row.big > .cell { padding-left: 3px }
.cell { padding: 0 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 0 }
.cell.id { width: 4px; text-align: right }
.cell.name { flex: 1; width: 0 }
.cell.wrap { white-space: normal }
.status { border: 1px solid white }
.progress { width: calc(var(--p, 0) * 1%); background-color: green }
.main { position: relative }
.toast { position: absolute; right: 1px; bottom: 0; background-color: rgb(60 60 90); padding: 0 1px }
.pop { position: fixed; top: 2px; left: 10px; width: 14px; height: 4px; background-color: rgb(90 40 40); z-index: 5;
  border: 1px solid white; transition: translate 120ms linear }
.row.nudge { position: relative; left: 1px; top: 0.5px }
.under { position: absolute; left: 3px; top: 3px; width: 8px; height: 2px; background-color: rgb(40 90 40); z-index: -1 }
`);
const HTML = 'http://www.w3.org/1999/xhtml';
const attr = (n: string, v: string) => ({ name: n, namespace: null, prefix: null, localName: n, value: v });
const t = e.doc.tree;
const el = (p: number, c: string) => { const x = t.createElement('div', HTML, c ? [attr('class', c)] : []); t.insert(p, x, null); return x; };
const tx = (p: number, d: string) => { const x = t.createText(d); t.insert(p, x, null); return x; };
const html = el(0, '');
const app = el(html, 'app');
const header = el(app, 'header');
tx(el(header, 'spinner'), '*');
tx(header, 'Title');
const main = el(app, 'main');
const side = el(main, 'side');
const items: number[] = [];
for (let i = 0; i < 5; i++) items.push(tx(el(side, 'item'), `Item ${i}`));
const table = el(main, 'table');
const rows: number[] = [];
const names: number[] = [];
for (let i = 0; i < 30; i++) {
	const r = el(table, 'row');
	rows.push(r);
	tx(el(r, 'cell id'), String(i));
	names.push(tx(el(r, 'cell name'), `worker-${i} with a long name`));
}
const status = el(app, 'status');
const progress = el(status, 'progress');
tx(progress, 'p');

let stream = '';
let now = 0;
let failures = 0;
const dec = new TextDecoder();
const frame = (dt = 16) => { now += dt; const b = e.frame(now); stream += dec.decode(b); return b.length; };
const check = (name: string) => {
	const inc = frame();
	const grid = e.grid();
	e.x.forceRebuild();
	const extra = frame(0);
	const term = print(stream, W, H).split('\n').map((l: string) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');
	const ok = extra === 0 && term === grid;
	if (!ok) failures++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(28)} incremental ${String(inc).padStart(5)} B, full-pass residue ${extra} B${term === grid ? '' : ', terminal != grid'}`);
	if (!ok) {
		const g = grid.split('\n');
		const m = term.split('\n');
		for (let i = 0; i < Math.max(g.length, m.length); i++) if (g[i] !== m[i]) console.log(`  row ${i}\n    grid ${JSON.stringify(g[i])}\n    term ${JSON.stringify(m[i])}`);
	}
};
check('first frame');
check('idle (spinner)');
t.setAttribute(rows[1]!, attr('class', 'row sel'));
check('select row 1');
t.setAttribute(rows[1]!, attr('class', 'row'));
t.setAttribute(rows[2]!, attr('class', 'row hover'));
check('move hover');
t.setAttribute(progress, attr('style', '--p: 40'));
check('progress 40%');
t.setData(names[3]!, 'renamed');
check('shorter text');
t.setData(names[4]!, 'a much much longer name that overflows the cell for sure');
check('longer text (ellipsis)');
t.setAttribute(rows[5]!, attr('class', 'row big'));
check('padding change (layout)');
const wrapCell = el(rows[7]!, 'cell wrap');
tx(wrapCell, 'x');
check('insert cell (epoch)');
t.setData(items[0]!, 'Item zero is long and wraps here');
check('sidebar text wraps');
t.remove(rows[0]!);
check('remove first row');
const toast = el(main, 'toast');
const toastText = tx(toast, 'saved');
check('insert absolute toast');
t.setAttribute(toast, attr('style', 'translate: 0 -2px'));
check('translate toast');
t.setAttribute(toast, attr('style', 'translate: 0 -2px; right: 6px'));
check('move toast inset');
t.setData(toastText, 'saved 3 files');
check('toast text grows');
const pop = el(app, 'pop');
tx(pop, 'popup over all');
check('insert fixed popup');
t.setAttribute(pop, attr('style', 'translate: 2.5px 1.25px'));
for (let i = 0; i < 4; i++) frame();
check('popup mid-transition');
for (let i = 0; i < 10; i++) frame();
check('popup transition done');
const under = el(main, 'under');
tx(under, 'below');
check('negative z under content');
t.setAttribute(rows[6]!, attr('class', 'row nudge'));
check('relative row (fractional)');
t.setAttribute(pop, attr('style', 'translate: 2.5px 1.25px; z-index: -2'));
check('z-index change');
t.setAttribute(toast, attr('style', 'position: static'));
check('toast back in flow');
t.setAttribute(toast, attr('style', 'translate: 1px 0'));
check('toast absolute again');
e.resize(50, 12);
stream = '';
check('resize 50x12');
// Long incremental runs between checks: caches, orphans and fragment slots across many frames.
let seed = 7;
const rand = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const words = ['a', 'bb', 'worker', 'a rather long name that will not fit', '', 'x y z', '漢字テキスト'];
const classes = ['row', 'row sel', 'row hover', 'row big', 'row sel big'];
const liveRows = rows.slice(1);
for (let round = 0; round < 6; round++) {
	for (let i = 0; i < 50; i++) {
		const k = rand(6);
		if (k === 0) t.setAttribute(liveRows[rand(liveRows.length)]!, attr('class', classes[rand(classes.length)]!));
		else if (k === 1) t.setData(names[1 + rand(names.length - 1)]!, words[rand(words.length)]!);
		else if (k === 2) t.setAttribute(progress, attr('style', `--p: ${rand(101)}`));
		else if (k === 3) t.setData(items[rand(items.length)]!, words[rand(words.length)]!);
		else if (rand(2)) t.setAttribute(pop, attr('style', `translate: ${rand(40) / 4 - 5}px ${rand(24) / 8 - 1}px`));
		else t.setAttribute(toast, attr('style', `translate: ${-rand(30) / 3}px ${-rand(9) / 3}px; right: ${rand(5)}px`));
		frame();
	}
	check(`random round ${round} (50 frames)`);
}
console.log(failures ? `${failures} failing` : 'all ok');
if (failures) process.exitCode = 1;
