// How parse and style time grow with sibling count and nesting depth, for spotting quadratic paths. Each size runs on
// a fresh engine; times are wall clock in ms. Run from css/: node ../ui/engine/test/scaling.ts [wide|deep]
import { createEngine } from './engine.ts';

const which = process.argv[2] ?? 'both';
const shapes: Record<string, (n: number) => string> = {
	wide: (n) => '<div>a</div>'.repeat(n),
	deep: (n) => '<div>'.repeat(n) + 'z' + '</div>'.repeat(n),
};
for (const [name, make] of Object.entries(shapes)) {
	if (which !== 'both' && which !== name) continue;
	for (const n of [2500, 5000, 10000, 20000]) {
		const e = await createEngine(80, 24);
		e.doc.addStyleSheet('html, body, div { display: block; margin: 0 }');
		const html = make(n);
		let t = performance.now();
		e.parse(html);
		const parse = performance.now() - t;
		t = performance.now();
		e.x.advance(1);
		const style = performance.now() - t;
		console.log(`${name} ${String(n).padStart(5)}  parse ${parse.toFixed(0).padStart(6)}  style ${style.toFixed(0).padStart(6)}`);
	}
}
