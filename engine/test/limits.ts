// Limits against hostile documents: nesting past MAX_DEPTH builds flattened instead of overflowing the stack,
// oversized content fails the frame instead of growing without bound, and viewports that would overflow are refused.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html, body, div { display: block; margin: 0 } `;
const decode = (b: Uint8Array) => new TextDecoder().decode(b);

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${JSON.stringify(got)}\n--- want\n${JSON.stringify(want)}\n`);
}

{
	const e = await createEngine(20, 4);
	e.doc.addStyleSheet(BASE + '.deep { color: rgb(0 255 0) }');
	e.parse('<div>'.repeat(5000) + '<span class=deep>z</span>' + '</div>'.repeat(5000));
	e.frame(0);
	eq('content nested past the depth limit still renders', [e.grid(), (e.x.cellFg(0, 0) >>> 0).toString(16)], ['z', 'ff00ff00']);
	e.doc.addStyleSheet('.deep { color: rgb(255 0 0) }');
	e.frame(0);
	const inc = [e.grid(), (e.x.cellFg(0, 0) >>> 0).toString(16)];
	e.x.forceRebuild();
	e.frame(0);
	eq('an incremental restyle past the limit matches a full build', inc, [e.grid(), (e.x.cellFg(0, 0) >>> 0).toString(16)]);
}

{
	const e = await createEngine(20, 2);
	e.doc.addStyleSheet(BASE);
	e.parse(`<div>${'x'.repeat(16777217)}</div>`);
	eq('text past the code point limit fails the frame', e.x.frame(0), -1);
	e.parse('<div>ok</div>');
	e.frame(0);
	eq('and a smaller document renders after it', e.grid(), 'ok');
}

{
	const e = await createEngine(4, 2);
	const refused = [[0, 10], [10, -1], [46341, 46341], [65536, 65536], [1025, 1024]].map(([w, h]) => e.x.viewport(w, h));
	eq('refuses viewports that are empty or would hold more than 1 << 20 cells', refused, [-2, -2, -2, -2, -2]);
	eq('accepts one at the limit', e.x.viewport(1024, 1024), 0);
}

{
	const e = await createEngine(4, 1300);
	e.doc.addStyleSheet(BASE);
	e.parse('<div>hi</div>');
	const out = decode(e.frame(0));
	eq('writes cursor rows past 999', out.match(/\x1b\[\d+;\d+H/g)!.slice(-1), ['\x1b[1300;1H']);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
