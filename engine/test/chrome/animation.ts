// Compares animations and transitions with Chrome's. Each case runs the same steps in both: a step may set class
// attributes or move an element, then both are read at the given times. Chrome's animations are paused and sought, so its numbers do not
// depend on how fast it runs.
//   node ui/engine/test/chrome/animation.ts [--record]
// --record asks Chrome again, which changing the cases or the times needs. It takes CHROME as record.ts does.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createEngine } from '../engine.ts';
import { cellFont } from './font.ts';

const CELL = [8, 16] as const;
const [W, H] = [80, 24];
const BASE = `html,body{display:block;margin:0;padding:0}div{display:block}html{width:${W * CELL[0]}px;height:${H * CELL[1]}px;font:${CELL[1]}px/1 cells;color:rgb(0 0 0)}`;
const PROPS = ['opacity', 'color', 'background-color', 'filter'];

/** Sets class attributes by id, sets or removes inert, or moves an element before another, `at` ms after the start, before that time is read. */
interface Step { at: number; set?: Record<string, string>; inert?: Record<string, boolean>; move?: [id: string, before: string] }
interface Case { name: string; css: string; html: string; times: number[]; steps?: Step[] }

const IN = '@keyframes in{from{opacity:0;translate:var(--from) 0}}.t{width:fit-content;animation:in 250ms ease-out backwards;animation-delay:calc(var(--index)*40ms)}';
const LIST = (from: string) => `<div style="--from:${from}">${[0, 1, 2, 3].map((i) => `<div id=t${i} class=t style="--index:${i}">task ${i}</div>`).join('')}</div>`;

// The Preact form's own stylesheet, on its list with a held task and three changing ones. A branch without the form
// leaves its cases out.
const sheet = new URL('../../../examples/preact/src/app.css', import.meta.url);
const FORM = existsSync(sheet) ? readFileSync(sheet, 'utf8') : null;
const LIST_FORM = `<main><div class=app><div id=u class=list style="grid-column:2;--from:1;--sweep:1;--gone:0ms;--open:0ms">${[0, 1, 2, 3].map((i) => `<div id=t${i} class="task" style="--turn:${Math.max(0, i - 1)};--delay:calc(var(--turn)*50ms)"><span id=s${i} style="display:flex"><i id=l${i} style="--at:0">ta</i><i id=r${i} style="--at:1">sk ${i}</i></span></div>`).join('')}</div></div></main>`;

const SHOW = '.none{display:none}.t{opacity:1;height:16px;transition:opacity 100ms linear,height 100ms linear,display 100ms allow-discrete}.t.none{opacity:0}@starting-style{.t{opacity:0;height:0}}';

const all: (Omit<Case, 'css'> & { css: string | null })[] = [
	{ name: 'a staggered list slides in from the right', css: IN, html: LIST('4ch'), times: [0, 30, 60, 125, 200, 300, 370, 500] },
	{ name: 'and from the left', css: IN, html: LIST('-4ch'), times: [0, 100, 200, 400] },
	{ name: 'a task moved down the list does not start again', css: IN, html: LIST('4ch'), times: [600, 700, 716, 760, 900], steps: [{ at: 700, set: { t0: 't late' } }] },
	{ name: 'a delay that grows past the time leaves a finished animation finished', css: '@keyframes k{from{width:0}}#a{width:100px;animation:k 200ms linear backwards}#a.b{animation-delay:100ms}', html: '<div id=a></div>', times: [100, 400, 416, 460, 600], steps: [{ at: 400, set: { a: 'b' } }] },
	{ name: 'a delay that grows moves a running one back', css: '@keyframes k{from{width:0}}#a{width:100px;animation:k 200ms linear backwards}#a.b{animation-delay:50ms}', html: '<div id=a></div>', times: [100, 116, 200, 300], steps: [{ at: 100, set: { a: 'b' } }] },
	{ name: 'var() in a keyframe follows the element', css: '@keyframes k{from{width:var(--w)}}#a{--w:300px;width:100px;animation:k 200ms linear}#a.b{--w:200px}', html: '<div id=a></div>', times: [50, 100, 150], steps: [{ at: 100, set: { a: 'b' } }] },
	{ name: 'var() in a keyframe: a fallback, a keyword, and one that does not resolve', css: '@keyframes k{from{width:var(--no,300px);margin-left:var(--i);height:var(--no)}}#a{--i:initial;width:100px;margin-left:40px;height:32px;animation:k 200ms linear}', html: '<div id=a></div>', times: [0, 100, 200] },
	{ name: 'var() in a shorthand in a keyframe', css: '@keyframes k{from{margin:0 var(--m)}}#a{--m:80px;width:100px;animation:k 200ms linear}', html: '<div id=a></div>', times: [0, 100, 200] },
	{ name: 'an entry fades and stays gone', css: '@keyframes fade{to{opacity:0}}#a{color:rgb(255 255 255);animation:fade 600ms ease-in forwards}', html: '<div id=a>x</div>', times: [0, 150, 300, 450, 600, 700] },
	{ name: 'the notice slides up, waits and fades', css: '@keyframes n{from{translate:0 2lh}6%{translate:0 0}94%{opacity:1}to{opacity:0}}@keyframes d{from{width:100%}to{width:0}}#n{position:fixed;right:2ch;bottom:1lh;width:20ch;height:1lh;animation:n 4s ease-out forwards}#d{height:1lh;animation:d 4s linear forwards}', html: '<div id=n><div id=d></div></div>', times: [0, 60, 120, 240, 1000, 3000, 3800, 3900, 4000, 4100] },
	{ name: 'a meter grows', css: '#a{width:160px}#b{width:25%;height:16px;transition:width 450ms ease-out}#b.h{width:50%}', html: '<div id=a><div id=b></div></div>', times: [0, 116, 200, 350, 460, 600], steps: [{ at: 16, set: { b: 'h' } }] },
	{ name: 'a transition reversed half way', css: '#b{color:rgb(255 255 255/.5);transition:color 300ms}#b.h{color:rgb(255 255 255)}', html: '<div id=b>x</div>', times: [100, 166, 200, 250, 400], steps: [{ at: 16, set: { b: 'h' } }, { at: 166, set: { b: '' } }] },
	{ name: 'blur() from none, to it, and turned back', css: '.t{filter:none;transition:filter 200ms linear}.t.b{filter:blur(8px)}@starting-style{.t{filter:blur(4px)}}', html: '<div id=a class=t>x</div>', times: [0, 50, 200, 350, 400, 420, 500, 700], steps: [{ at: 300, set: { a: 't b' } }, { at: 400, set: { a: 't' } }] },
	{ name: 'the form: tasks come in', css: FORM, html: LIST_FORM, times: [0, 20, 60, 100, 200, 300, 400, 600] },
	{ name: 'the form: three tasks leave around one that stays, and two come back', css: FORM, html: LIST_FORM, times: [500, 516, 560, 650, 720, 760, 800, 900, 1000, 1300], steps: [{ at: 500, set: { t2: 'task done' }, inert: { t1: true, t2: true, t3: true } }, { at: 900, inert: { t1: false, t3: false } }] },
	{ name: 'the form: tasks turn back half way out', css: FORM, html: LIST_FORM, times: [500, 560, 600, 640, 900], steps: [{ at: 500, inert: { t1: true, t2: true } }, { at: 560, inert: { t1: false, t2: false } }] },
	{ name: 'the form: rows hold until the last task is gone, and new ones open then', css: FORM && `${FORM}.list{display:flex;flex-direction:column}.gone{--gone:340ms!important;--open:340ms!important}`, html: LIST_FORM, times: [400, 500, 600, 640, 700, 780, 839, 840, 856, 960, 1300], steps: [{ at: 400, inert: { t0: true } }, { at: 500, set: { u: 'list gone', t2: 'task done' }, inert: { t0: false, t1: true, t2: true, t3: true } }] },
	{ name: 'the form: tasks swap places with others', css: FORM && `${FORM}.list{display:flex;flex-direction:column;position:relative}.swap{--gone:290ms!important;--open:80ms!important}`, html: LIST_FORM, times: [600, 616, 660, 679, 680, 696, 740, 800, 889, 890, 1000, 1300], steps: [{ at: 0, inert: { t2: true, t3: true } }, { at: 600, set: { u: 'list swap' }, inert: { t0: true, t1: true, t2: false, t3: false } }] },
	{ name: 'the form: the notice comes and goes', css: FORM, html: '<main><div id=n class=notice><div><span>x</span><div class=meter><div id=m></div></div></div></div></main>', times: [0, 60, 240, 1000, 4000, 4100, 4300], steps: [{ at: 4000, inert: { n: true } }] },
	{ name: 'the form: a finished task fades', css: FORM, html: LIST_FORM, times: [500, 516, 600, 700, 900], steps: [{ at: 500, set: { t2: 'task done' } }] },
	{ name: '@starting-style: staggered, and nested', css: '.t{width:80px;opacity:1;transition:opacity 200ms ease-out var(--d),translate 200ms ease-out var(--d),width 200ms;@starting-style{opacity:0;translate:4ch 0;width:0}}', html: [0, 1, 2].map((i) => `<div id=t${i} class=t style="--d:${i * 40}ms">x</div>`).join(''), times: [0, 20, 100, 200, 260, 400] },
	{ name: '@starting-style: shown, hidden and shown again', css: SHOW, html: '<div id=p><div id=a class="t none">x</div><div id=b>y</div></div>', times: [0, 20, 70, 220, 270, 330, 420, 470, 700], steps: [{ at: 20, set: { a: 't' } }, { at: 220, set: { a: 't none' } }, { at: 420, set: { a: 't' } }] },
	{ name: '@starting-style: turned back half way', css: SHOW, html: '<div id=p><div id=a class="t none">x</div><div id=b>y</div></div>', times: [70, 110, 170, 190, 300], steps: [{ at: 20, set: { a: 't' } }, { at: 70, set: { a: 't none' } }, { at: 110, set: { a: 't' } }] },
	{ name: '@starting-style: under an ancestor shown, hidden and shown again', css: SHOW, html: '<div id=p class=none><div id=q><div id=a class=t>x</div></div></div>', times: [0, 20, 70, 300, 350, 400, 450, 600], steps: [{ at: 20, set: { p: '' } }, { at: 300, set: { p: 'none' } }, { at: 400, set: { p: '' } }] },
	{ name: '@starting-style: a moved element starts again, with its animations', css: `${SHOW}@keyframes k{from{margin-left:40px}}.k{animation:k 100ms linear}`, html: '<div id=p><div id=a class=t>x</div><div id=b class="t k">y</div></div>', times: [50, 300, 350, 500], steps: [{ at: 300, move: ['b', 'a'] }] },
	{ name: 'a transition does not outlive a hidden ancestor, or start under one', css: '.none{display:none}.c{opacity:1;transition:opacity 200ms linear}.h{opacity:.5}', html: '<div id=p><div id=a class=c>x</div></div>', times: [50, 100, 120, 200, 210, 260, 300, 350], steps: [{ at: 20, set: { a: 'c h' } }, { at: 100, set: { p: 'none' } }, { at: 120, set: { a: 'c' } }, { at: 200, set: { p: '', a: 'c h' } }, { at: 300, set: { a: 'c' } }] },
	{ name: 'a color to transparent', css: '#b{background-color:rgb(255 255 255);transition:background-color 200ms linear}#b.h{background-color:transparent}', html: '<div id=b>x</div>', times: [16, 66, 116, 300], steps: [{ at: 16, set: { b: 'h' } }] },
];
const cases = all.filter((c): c is Case => c.css !== null);
cases[2]!.css += '.late{animation-delay:120ms}';

type Read = Record<string, (number | string)[]>;
const signature = (c: Case) => createHash('sha256').update(JSON.stringify([BASE, PROPS, c])).digest('hex').slice(0, 16);
const file = new URL('./animation.json', import.meta.url);

/** Every time of a case, in order: steps first, then reads. */
const plan = (c: Case) => [...new Set([...c.times, ...(c.steps ?? []).map((s) => s.at)])].sort((a, b) => a - b).map((at) => ({ at, set: Object.assign({}, ...(c.steps ?? []).filter((s) => s.at === at).map((s) => s.set)) as Record<string, string>, inert: Object.assign({}, ...(c.steps ?? []).filter((s) => s.at === at).map((s) => s.inert)) as Record<string, boolean>, moves: (c.steps ?? []).flatMap((s) => (s.at === at && s.move ? [s.move] : [])), read: c.times.includes(at) }));

function record(): Read[][] {
	const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
	const dir = mkdtempSync(`${tmpdir()}/chrome-animation-`);
	const page = `<!doctype html><meta charset=utf-8><body><iframe style="width:${W * CELL[0]}px;height:${H * CELL[1]}px;border:0"></iframe><script>
(async () => {
	const d = document.querySelector('iframe').contentDocument;
	d.open(); d.write('<!doctype html><style></style><body>'); d.close();
	const font = new d.defaultView.FontFace('cells', 'url(data:font/ttf;base64,${cellFont(CELL[0] / CELL[1])})');
	await font.load(); d.fonts.add(font);
	const out = [];
	for (const [c, plan] of ${JSON.stringify(cases.map((c) => [c, plan(c)])).replace(/<\//g, '<\\/')}) {
		d.body.innerHTML = '';
		d.querySelector('style').textContent = ${JSON.stringify(BASE)} + c.css;
		d.body.innerHTML = c.html;
		const born = new Map();
		// Holds each animation at the time of the plan, whenever it began.
		const seek = (at) => { for (const a of d.getAnimations()) { if (!born.has(a)) { born.set(a, at); a.pause(); } const t = at - born.get(a); if (t < a.effect.getComputedTiming().endTime) a.currentTime = t; else a.finish(); } };
		const reads = [];
		seek(0);
		for (const { at, set, inert, moves, read } of plan) {
			seek(at);
			for (const [id, value] of Object.entries(set)) d.getElementById(id).className = value;
			for (const [id, value] of Object.entries(inert)) d.getElementById(id).inert = value;
			for (const [id, before] of moves) { const ref = d.getElementById(before); ref.parentNode.insertBefore(d.getElementById(id), ref); }
			d.body.offsetWidth;
			seek(at);
			if (!read) continue;
			const r = {};
			for (const e of d.querySelectorAll('[id]')) {
				const b = e.getBoundingClientRect();
				const s = d.defaultView.getComputedStyle(e);
				r[e.id] = [b.x, b.y, b.width, b.height, ...${JSON.stringify(PROPS)}.map((p) => s.getPropertyValue(p))];
			}
			reads.push(r);
		}
		out.push(reads);
	}
	document.body.innerHTML = '';
	document.body.append(Object.assign(document.createElement('pre'), { textContent: '@@' + JSON.stringify(out) + '@@' }));
})();
</script>`;
	try {
		writeFileSync(`${dir}/page.html`, page);
		const dom = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${dir}/profile`, '--virtual-time-budget=20000', '--dump-dom', `file://${dir}/page.html`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 });
		return JSON.parse(/@@(.*?)@@/s.exec(dom)![1]!);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

async function run(c: Case): Promise<Read[]> {
	const e = await createEngine(W, H, undefined, [...CELL]);
	e.doc.addStyleSheet(BASE + c.css);
	e.parse(`<!doctype html><body>${c.html}`);
	const { x } = e;
	const ids = new Map<string, number>();
	const walk = (n: number) => {
		for (let k = x.nodeFirst(n); k > 0; k = x.nodeNext(k)) {
			if (x.nodeKind(k) === 2) {
				const id = /\bid=(\w+)/g;
				for (let a = 0; a < x.nodeAttrCount(k); a++) {
					const at = x.nodeAttrValueAddr(k, a);
					const v = new TextDecoder().decode(new Uint8Array(x.memory.buffer).slice(at, at + x.nodeAttrValueLen(k, a)));
					if (!ids.has(v) && [...c.html.matchAll(id)].some((m) => m[1] === v)) ids.set(v, k);
				}
			}
			walk(k);
		}
	};
	walk(0);
	// An animation starts on the frame after the one that makes it: a pair of frames at one time begins it there.
	const frame = (at: number) => { e.frame(at); e.frame(at); };
	const reads: Read[] = [];
	frame(0);
	for (const { at, set, inert, moves, read } of plan(c)) {
		frame(at);
		for (const [id, value] of Object.entries(set)) e.doc.tree.setAttribute(ids.get(id), { name: 'class', namespace: null, prefix: null, localName: 'class', value });
		for (const [id, value] of Object.entries(inert)) {
			const name = { name: 'inert', namespace: null, prefix: null, localName: 'inert' };
			if (value) e.doc.tree.setAttribute(ids.get(id), { ...name, value: '' });
			else e.doc.tree.removeAttribute(ids.get(id), { namespace: null, localName: 'inert' });
		}
		for (const [id, before] of moves) e.doc.tree.insert(x.nodeParent(ids.get(before)!), ids.get(id)!, ids.get(before)!);
		frame(at);
		if (!read) continue;
		const r: Read = {};
		for (const [id, n] of ids) {
			const s = e.doc.computedStyle(n);
			// An element without a box has NaN, where getBoundingClientRect gives 0.
			r[id] = [x.boxX(n) || 0, x.boxY(n) || 0, x.boxW(n) || 0, x.boxH(n) || 0, ...PROPS.map((p) => s.getPropertyValue(p))];
		}
		reads.push(r);
	}
	return reads;
}

/** A value's numbers, with an alpha of 1 written out, so spellings of one color compare equal. */
function numbers(v: number | string): number[] {
	if (typeof v === 'number') return [v];
	if (v === 'transparent') return [0, 0, 0, 0];
	if (v === 'white' || v === 'canvas') return [255, 255, 255, 1];
	const n = (v.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
	return /^rgb/.test(v) && n.length === 3 ? [...n, 1] : n;
}
function same(prop: string, a: number | string, b: number | string): boolean {
	const [p, q] = [numbers(a), numbers(b)];
	const slack = prop.endsWith('color') ? 1.01 : prop === 'opacity' ? 0.005 : 0.2;
	return p.length === q.length && p.every((v, i) => Math.abs(v - q[i]!) <= (prop.endsWith('color') && i === 3 ? 0.005 : slack));
}

if (process.argv.includes('--record')) {
	const reads = record();
	writeFileSync(file, `{\n${cases.map((c, i) => `${JSON.stringify(c.name)}: ${JSON.stringify([signature(c), reads[i]])}`).join(',\n')}\n}\n`);
	console.log(`${cases.length} cases recorded`);
}
const recorded = JSON.parse(readFileSync(file, 'utf8')) as Record<string, [from: string, reads: Read[]]>;
let failed = 0;
for (const c of cases) {
	const [from, want] = recorded[c.name] ?? ['', []];
	if (from !== signature(c)) {
		console.log(`FAIL ${c.name}: recorded from another case. Run it with --record`);
		failed++;
		continue;
	}
	const got = await run(c);
	const diff = c.times.toSorted((a, b) => a - b).flatMap((at, t) => Object.entries(want[t]!).flatMap(([id, w]) =>
		['x', 'y', 'w', 'h', ...PROPS].flatMap((prop, k) => (same(prop, got[t]![id]![k]!, w[k]!) ? [] : [`${at}ms ${id} ${prop}: ours ${got[t]![id]![k]} chrome ${w[k]}`]))));
	if (diff.length) failed++;
	console.log(diff.length ? `FAIL ${c.name}\n     ${diff.slice(0, 12).join('\n     ')}` : `ok   ${c.name}`);
}
if (cases.length < all.length) console.log(`${all.length - cases.length} skipped: examples/preact is not here`);
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
