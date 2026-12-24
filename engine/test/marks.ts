// Combining marks: a zero-width code point joins the cell of the glyph before it, is written right after that glyph,
// and redraws the cell when it changes. Run with --print to see every case.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html { display: block } body { display: block; margin: 0 } div { display: block } `;
const decode = (b: Uint8Array) => new TextDecoder().decode(b);
const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${JSON.stringify(got)}\n--- want\n${JSON.stringify(want)}\n`);
}

async function engine(css: string, html: string, w: number, h: number) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	return e;
}

function row(e: any, y: number, w: number): string {
	let s = '';
	for (let x = 0; x < w; x++) {
		if (e.x.cellAttr(x, y) & 256) continue;
		s += String.fromCodePoint(e.x.cell(x, y) || 32);
		for (let k = 0; k < e.x.cellMarks(x, y); k++) s += String.fromCodePoint(e.x.cellMark(x, y, k));
	}
	return s.replace(/ +$/, '');
}

{
	const e = await engine('', '<div>cafe\u0301!</div>', 8, 1);
	const out = plain(decode(e.frame(0)));
	eq('a mark joins the cell before it and takes no cell of its own', [row(e, 0, 8), e.x.cellMarks(3, 0), e.x.cell(4, 0)], ['cafe\u0301!', 1, 0x21]);
	eq('the diff writes the mark right after its glyph', out.startsWith('cafe\u0301!'), true);
}

{
	const e = await engine('', '<div>👨\u200D👩</div>', 8, 1);
	e.frame(0);
	eq('a ZWJ joins the wide glyph before it; the next emoji starts a new cell', [row(e, 0, 8), e.x.cellMarks(0, 0), e.x.cell(2, 0)], ['👨\u200D👩', 1, 0x1f469]);
}

{
	const e = await engine('', `<div>a${'\u0300'.repeat(9)}</div>`, 8, 1);
	e.frame(0);
	eq('keeps the first 8 marks and reports the drop', [e.x.cellMarks(0, 0), e.x.combiningExceeded()], [8, 1]);
	e.x.forceRebuild();
	e.frame(0);
	eq('reports the drop in every frame that makes one', e.x.combiningExceeded(), 1);
}

{
	const e = await engine('.c { width: 2px; overflow: clip }', '<div class=c>abe\u0301</div>', 6, 1);
	e.frame(0);
	eq('drops marks whose base glyph is clipped', [row(e, 0, 6), e.x.cellMarks(2, 0), e.x.combiningExceeded()], ['ab', 0, 0]);
}

{
	const e = await createEngine(6, 1);
	e.doc.addStyleSheet(BASE);
	e.parse('<div>e\u0301</div>');
	e.frame(0);
	// Same base glyph, a different mark: only the mark changed, and the cell is written again.
	const text = (() => {
		const found: number[] = [];
		const walk = (n: number) => {
			for (let c = e.x.nodeFirst(n); c >= 0; c = e.x.nodeNext(c)) {
				if (e.x.nodeKind(c) === 3) found.push(c);
				else walk(c);
			}
		};
		walk(0);
		return found[0]!;
	})();
	e.doc.tree.setData(text, 'e\u0300');
	const out = plain(decode(e.frame(0)));
	eq('a changed mark redraws its cell', out, 'e\u0300');
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
