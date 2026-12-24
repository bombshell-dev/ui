// Floats and the layout cache: restyles one length at a time in the float group's random trees, which keeps the box tree
// and its cached layouts, and compares each frame with a fresh engine's. Then documents made to be slow.
//   node ui/engine/test/floats.ts [seed]
import { base, H, W } from './chrome/case.ts';
import { generated } from './chrome/floats.cases.ts';
import { createEngine, type Engine } from './engine.ts';

async function open(css: string, html: string): Promise<Engine> {
	const e = await createEngine(W, H);
	e.doc.addStyleSheet(base([1, 1]) + css);
	e.parse(`<!doctype html><body>${html}`);
	e.frame(0);
	return e;
}

function elements({ x }: Engine): number[] {
	const out: number[] = [];
	const walk = (n: number) => {
		for (let c = x.nodeFirst(n); c > 0; c = x.nodeNext(c)) {
			if (x.nodeKind(c) === 2) out.push(c);
			walk(c);
		}
	};
	walk(0);
	return out;
}

const boxes = (e: Engine) => elements(e).map((n): number[] => [e.x.boxX(n), e.x.boxY(n), e.x.boxW(n), e.x.boxH(n)]);
const same = (a: number[], b: number[]) => a.every((v, k) => Object.is(v, b[k]) || Math.abs(v - b[k]!) < 1e-6);
const style = (value: string) => ({ name: 'style', namespace: null, prefix: null, localName: 'style', value });

let failed = 0;
const seed = Number(process.argv[2] ?? 1);
let s = seed;
const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
for (const [, name, css, html] of generated(150, seed)) {
	let now = html;
	const e = await open(css, html);
	const nodes = elements(e);
	for (let step = 1; step <= 8; step++) {
		const tags = [...now.matchAll(/<(?:div|span) id=\w+(?: style="([^"]*)")?>/g)];
		const styled = tags.flatMap((m, i) => (m[1] === undefined ? [] : [i]));
		const i = styled[r(styled.length)]!;
		const m = tags[i]!;
		const lengths = [...m[1]!.matchAll(/\d+px/g)];
		const at = lengths[r(lengths.length || 1)];
		// A negative margin lets a block's content reach floats above the block.
		const value = !at || r(5) === 0 ? `${m[1]!.replace(/margin-top:[^;]*;/, '')}margin-top:${-r(6)}px;` : `${m[1]!.slice(0, at.index)}${r(14)}px${m[1]!.slice(at.index + at[0].length)}`;
		const start = m.index + m[0].indexOf('style="') + 7;
		now = now.slice(0, start) + value + now.slice(start + m[1]!.length);
		e.doc.tree.setAttribute(nodes[nodes.length - tags.length + i]!, style(value));
		e.frame(step * 16);
		const f = await open(css, now);
		const [a, b] = [boxes(e), boxes(f)];
		const diff = a.flatMap((v, k) => (same(v, b[k]!) ? [] : [`element ${k}: updated ${v} fresh ${b[k]}`]));
		if (!diff.length && e.grid() === f.grid()) continue;
		failed++;
		console.log(`FAIL ${name} step ${step} (${m[0]} became ${value})\n     ${(diff.length ? diff : ['same boxes, different cells']).slice(0, 5).join('\n     ')}\n     ${now}`);
		break;
	}
}
console.log(failed ? `restyles: ${failed} failed` : 'restyles: ok');

const nest = (n: number, a: string, b = '') => a.repeat(n) + b + '</div>'.repeat(n);
const f = (side: string, w: number, h: number) => `<i style="display:block;float:${side};width:${w}px;height:${h}px"></i>`;
const slow: [name: string, ms: number, html: string][] = [
	['60 flow-roots, each too tall for the first gap', 500, nest(60, `<div style="display:flow-root"><div style="width:50px">${f('left', 40, 1)}${f('right', 41, 1)}`, 'x').replaceAll('</div>', '</div></div>')],
	['60 blocks with floats and flex containers', 500, nest(60, `<div style="display:flex"><div style="flex:1">${f('left', 1, 200)}<div>`, 'x y z').replaceAll('</div>', '</div></div></div>')],
	['60 floats in floats', 500, nest(60, `<div style="float:left">${f('left', 1, 1)}`, 'x y z')],
	['floats and blocks past what a number can hold', 500, `<div style="position:relative;top:0.3px">${f('left', 60, 1e30)}${f('left', 60, 1e17)}${f('right', 60, 1e30)}<div style="display:flow-root;height:1e16px;margin-top:0.1px">x</div>word</div>`],
	['20,000 floats', 3000, f('left', 3, 2).repeat(20000)],
	['20,000 floats of falling height', 3000, Array.from({ length: 20000 }, (_, k) => f('left', 0.001, 20000 - k)).join('')],
	['4,000 blocks back over 2,000 floats', 3000, Array.from({ length: 2000 }, (_, k) => f('left', 30, 1 + k / 1000)).join('') + '<div style="margin-top:-9999px;display:flow-root;width:70px">x</div>'.repeat(4000)],
	['4,000 lines beside 2,000 floats', 3000, Array.from({ length: 2000 }, (_, k) => f('right', 30, 2 + (k % 7))).join('') + `<div>${'word '.repeat(40000)}</div>`],
];
for (const [name, limit, html] of slow) {
	const e = await createEngine(W, H);
	e.doc.addStyleSheet(base([1, 1]));
	e.parse(`<!doctype html><body>${html}`);
	const t = performance.now();
	e.frame(0);
	const ms = performance.now() - t;
	if (ms > limit) failed++;
	console.log(`${ms > limit ? 'FAIL' : 'ok'} ${name}: ${ms.toFixed(0)} ms`);
}
process.exit(failed ? 1 : 0);
