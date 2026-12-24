// Compares animations and transitions with Chrome's. Each case runs the same steps in both: a step may set class
// attributes, then both are read at the given times. Chrome's animations are paused and sought, so its numbers do not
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
const PROPS = ['opacity', 'color', 'background-color'];

/** Sets class attributes by id, `at` ms after the start, before that time is read. */
interface Step { at: number; set: Record<string, string> }
interface Case { name: string; css: string; html: string; times: number[]; steps?: Step[] }

const IN = '@keyframes in{from{opacity:0;translate:var(--from) 0}}.t{width:fit-content;animation:in 250ms ease-out backwards;animation-delay:calc(var(--index)*40ms)}';
const LIST = (from: string) => `<div style="--from:${from}">${[0, 1, 2, 3].map((i) => `<div id=t${i} class=t style="--index:${i}">task ${i}</div>`).join('')}</div>`;

// The Preact form's own stylesheet, on its list with a held task and three changing ones. A branch without the form
// leaves its cases out.
const sheet = new URL('../../../examples/preact/src/app.css', import.meta.url);
const FORM = existsSync(sheet) ? readFileSync(sheet, 'utf8') : null;
const form = (state: string) => `<main><div class=app><div id=u style="grid-column:2;--from:4ch">${[0, 1, 2, 3].map((i) => `<div id=t${i} class="task${i ? state : ''}" style="--delay:${Math.max(0, i - 1) * 40}ms"><span id=s${i}>task ${i}</span></div>`).join('')}</div></div></main>`;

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
	{ name: 'the form: tasks come in', css: FORM, html: form(''), times: [0, 20, 60, 100, 200, 300, 400] },
	{ name: 'the form: three tasks leave around one that stays', css: FORM, html: form(''), times: [500, 516, 560, 650, 720, 760, 800, 900], steps: [{ at: 500, set: { t1: 'task leaving', t2: 'task done leaving', t3: 'task leaving' } }] },
	{ name: 'the form: a finished task fades', css: FORM, html: form(''), times: [500, 516, 600, 700, 900], steps: [{ at: 500, set: { t2: 'task done' } }] },
	{ name: 'a color to transparent', css: '#b{background-color:rgb(255 255 255);transition:background-color 200ms linear}#b.h{background-color:transparent}', html: '<div id=b>x</div>', times: [16, 66, 116, 300], steps: [{ at: 16, set: { b: 'h' } }] },
];
const cases = all.filter((c): c is Case => c.css !== null);
cases[2]!.css += '.late{animation-delay:120ms}';

type Read = Record<string, (number | string)[]>;
const signature = (c: Case) => createHash('sha256').update(JSON.stringify([BASE, PROPS, c])).digest('hex').slice(0, 16);
const file = new URL('./animation.json', import.meta.url);

/** Every time of a case, in order: steps first, then reads. */
const plan = (c: Case) => [...new Set([...c.times, ...(c.steps ?? []).map((s) => s.at)])].sort((a, b) => a - b).map((at) => ({ at, set: Object.assign({}, ...(c.steps ?? []).filter((s) => s.at === at).map((s) => s.set)) as Record<string, string>, read: c.times.includes(at) }));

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
		const seek = (at) => { for (const a of d.getAnimations()) { if (!born.has(a)) { born.set(a, at); a.pause(); } a.currentTime = at - born.get(a); } };
		const reads = [];
		seek(0);
		for (const { at, set, read } of plan) {
			seek(at);
			for (const [id, value] of Object.entries(set)) d.getElementById(id).className = value;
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
	for (const { at, set, read } of plan(c)) {
		frame(at);
		for (const [id, value] of Object.entries(set)) e.doc.tree.setAttribute(ids.get(id), { name: 'class', namespace: null, prefix: null, localName: 'class', value });
		frame(at);
		if (!read) continue;
		const r: Read = {};
		for (const [id, n] of ids) {
			const s = e.doc.computedStyle(n);
			r[id] = [x.boxX(n), x.boxY(n), x.boxW(n), x.boxH(n), ...PROPS.map((p) => s.getPropertyValue(p))];
		}
		reads.push(r);
	}
	return reads;
}

/** A value's numbers, with an alpha of 1 written out, so spellings of one color compare equal. */
function numbers(v: number | string): number[] {
	if (typeof v === 'number') return [v];
	if (v === 'transparent') return [0, 0, 0, 0];
	if (v === 'white') return [255, 255, 255, 1];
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
