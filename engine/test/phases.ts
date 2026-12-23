// Per-phase time of the merged engine's frame, on the bench tree: where a style-change frame goes.
import { createEngine } from './engine.ts';

const TODAY = process.argv[3] === 'today';

const ROWS = Number(process.argv[2] ?? 200);
const e: any = TODAY
	? { doc: new (await import(`${process.cwd()}/src/index.ts`)).StyleDocument({ environment: { width: 120, height: 40 } }) }
	: await createEngine(120, 40);
const src = (await import('node:fs')).readFileSync(new URL('./bench-frame.ts', import.meta.url), 'utf8');
const css = src.slice(src.indexOf('const CSS = `') + 13, src.indexOf('`;', src.indexOf('const CSS = `')));
e.doc.addStyleSheet(css);
const HTML = 'http://www.w3.org/1999/xhtml';
const attr = (n: string, v: string) => ({ name: n, namespace: null, prefix: null, localName: n, value: v });
const el = (p: number, c: string) => { const x = e.doc.tree.createElement('div', HTML, c ? [attr('class', c)] : []); e.doc.tree.insert(p, x, null); return x; };
const tx = (p: number, d: string) => { const t = e.doc.tree.createText(d); e.doc.tree.insert(p, t, null); };
const html = el(0, ''); const app = el(html, 'app'); const header = el(app, 'header'); tx(el(header, 'spinner'), '◐');
const main = el(app, 'main'); const side = el(main, 'sidebar'); for (let i = 0; i < 20; i++) tx(el(side, 'item'), `Group ${i}`);
const table = el(main, 'table'); const rows: number[] = [];
for (let i = 0; i < ROWS; i++) { const r = el(table, 'row'); rows.push(r); tx(el(r, 'cell id'), String(i)); tx(el(r, 'cell name'), `worker-${i} name`); tx(el(r, 'cell state ok'), 'running'); tx(el(r, 'cell num'), '1'); }
el(app, 'status');
const x = e.x;
if (TODAY) {
	const { Dirty } = await import(`${process.cwd()}/src/index.ts`);
	const clear = (ns: number[]) => { for (const n of ns) e.doc.tree.clearDirty(n, Dirty.Build); return ns.length; };
	e.doc.setTime(0);
	clear(e.doc.update());
	let acc = 0;
	let count = 0;
	for (let i = 0; i < 40; i++) {
		e.doc.tree.setAttribute(rows[(i + 9) % 10]!, attr('class', 'row'));
		e.doc.tree.setAttribute(rows[i % 10]!, attr('class', 'row hover'));
		const t = performance.now();
		const ns = e.doc.update();
		acc += performance.now() - t;
		count += clear(ns);
	}
	console.log(`today update ${(acc / 40).toFixed(3)}ms, ${count / 40} rebuilt`);
	process.exit(0);
}
e.frame(0);
const acc = [0, 0, 0, 0, 0];
const N = 40;
for (let i = 0; i < N; i++) {
	e.doc.tree.setAttribute(rows[(i + 9) % 10]!, attr('class', 'row'));
	e.doc.tree.setAttribute(rows[i % 10]!, attr('class', 'row hover'));
	let t = performance.now();
	for (let s = 1; s <= 4; s++) { const r = x.advance(s); if (r < 0) throw new Error(`advance ${s}: ${r}`); const n = performance.now(); acc[s - 1] += n - t; t = n; }
	x.frame(20000 + i * 16); acc[4] += performance.now() - t;
}
console.log(['style', 'build', 'layout', 'paint', 'diff'].map((k, i) => `${k} ${(acc[i]! / N).toFixed(3)}ms`).join('  '));
