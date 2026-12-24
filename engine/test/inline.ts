// Inline formatting as pictures of the grid: white-space modes, nowrap inline boxes, blocks inside inline boxes,
// inline backgrounds and bounds, and rounded border corners. Run with --print to see every case's picture.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html { display: block } body { display: block; margin: 0 } div { display: block } `;

async function engine(css: string, html: string, w: number, h: number) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	e.frame(0);
	return e;
}

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${typeof got === 'string' ? got : JSON.stringify(got)}\n--- want\n${typeof want === 'string' ? want : JSON.stringify(want)}\n`);
}

async function check(name: string, css: string, html: string, want: string, size: { w: number; h: number }) {
	const e = await engine(css, html, size.w, size.h);
	eq(name, e.grid(), want.replace(/^\n/, ''));
}

await check('pre-line keeps newlines and drops the spaces around them', `.p { white-space: pre-line }`, `<div class=p>a   b  \n   c</div>`, `
a b
c`, { w: 10, h: 3 });

await check('a line separator forces a break', `.p { width: 16px }`, `<div class=p>Lorem ipsum.        Dolor\n   sit\tamet. \u2028consectetur</div>`, `
Lorem ipsum.
Dolor sit amet.
consectetur`, { w: 18, h: 4 });

await check('a nowrap inline box has no break opportunities inside it', `.p { width: 5px } .n { white-space: nowrap }`, `<div class=p>aa <span class=n>bb cc</span></div>`, `
aa
bb cc`, { w: 8, h: 3 });

await check('a block inside an inline box splits the line around it', `.p { width: 20px }`, `<div class=p><span>First line<div>Second line</div>Third line</span>, yes</div>`, `
First line
Second line
Third line, yes`, { w: 20, h: 4 });

await check('a border radius rounds each corner glyph', `.b { box-sizing: border-box; width: 6px; height: 3px; border: 1px solid; border-radius: 1px 0 1px 0 }`, `<div class=b></div>`, `
╭────┐
│    │
└────╯`, { w: 8, h: 3 });

{
	const e = await engine(`.p { width: 6px } .i { background-color: rgb(0 0 255) } .g { background-color: rgb(0 255 0) }`, `<div class=p>ab <span class=i>cd <span class=g>e</span>f</span></div>`, 8, 3);
	const bgs = [0, 1].map((y) => [...Array(6).keys()].map((x) => {
		const c = e.x.cellBg(x, y) >>> 0;
		return c === 0xff0000ff ? 'B' : c === 0xff00ff00 ? 'G' : '.';
	}).join('').replace(/\.+$/, ''));
	eq('an inline box paints its background behind its text on every line, under its descendants', bgs, ['...BB', 'GB']);
}

{
	const e = await engine(`.p { width: 6px }`, `<div class=p>a <span>bc de</span></div>`, 10, 4);
	const n = e.x.hit(3, 0);
	eq('an inline box hits on every line it wraps onto', [e.grid(), e.x.hit(0, 1) === n, e.x.hit(0, 0) === n], ['a bc\nde', true, false]);
	eq('an inline box\'s bounds are the union of its lines', [e.x.boxX(n), e.x.boxY(n), e.x.boxW(n), e.x.boxH(n)], [0, 0, 4, 2]);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
