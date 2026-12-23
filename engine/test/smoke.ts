// Parses HTML with html's tree construction straight into css's store, then styles it, all in the merged module.
import { hostDir } from './host.ts';

const wasm = process.argv[2] ?? new URL('../build/engine.zena.wasm', import.meta.url).pathname;
const { StyleDocument } = await import(`${hostDir(wasm)}/index.ts`);
const doc = new StyleDocument({ environment: { width: 80, height: 24 } });
const x = (globalThis as any).__mergedEngine;

const html = '<!doctype html><div class=app><p id=a>Hi <b>there</b></p><ul><li>one<li>two</ul></div>';
const bytes = new TextEncoder().encode(html);
const at = x.inbuf(bytes.length);
new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
console.log('parseDocument', x.parseDocument(bytes.length));

const src = doc.tree.source;
function dump(n: number, depth: number): void {
	const kind = src.type(n);
	const name = kind === 1 ? src.name(n) : kind === 3 ? JSON.stringify(src.data(n)) : `#${kind}`;
	const attrs = kind === 1 ? Array.from(src.attributes(n), (a: any) => ` ${a.localName}=${a.value}`).join('') : '';
	console.log(`${'  '.repeat(depth)}${n} ${name}${attrs}`);
	for (const c of Array.from(src.children(n)) as number[]) dump(c, depth + 1);
}
dump(0, 0);

doc.addStyleSheet('.app { display: flex; padding: 1px 2px } #a { color: red } li { color: rgb(0 128 0) }');
console.log('update', doc.update().length, 'elements built');
const p = doc.querySelector(0, '#a');
const app = doc.querySelector(0, '.app');
const li = doc.querySelectorAll(0, 'li');
console.log('app display', doc.computedStyle(app).get('display'), 'padding-left', doc.computedStyle(app).get('padding-left'));
console.log('#a color', doc.computedStyle(p).get('color'));
console.log('li colors', li.map((n: number) => doc.computedStyle(n).get('color')));
