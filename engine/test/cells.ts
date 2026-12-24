// The same page with 1px to a cell and with cells of 8 by 16 px, lengths in columns and rows: both draw the same cells.
import { createEngine } from './engine.ts';

const css = (col: string, row: string) => `html,body,div{display:block} .f{display:flex} body{height:100%}
#a{padding:1${row} 2${col};border:1px solid;width:20${col}} #b{position:relative;left:3${col};top:1${row};background-color:rgb(200 0 0)}
#c{position:absolute;right:2${col};bottom:1${row};width:9${col};height:3${row};background-color:rgb(0 90 0);overflow:hidden}
#d{translate:1${col} -1${row};z-index:2} #e{background-color:rgb(0 0 90);width:50%;gap:1${col};align-items:center;height:5${row}}
#f{height:40${row};overflow:hidden} #g{translate:0 -20${row}} i{display:inline-block;width:4${col};height:2${row}}`;
const html = `<body><div id=a>one 漢字 two three four</div><div id=e class=f><div id=b>shifted</div><div>x<i>y</i>z</div></div>
<div id=c><div id=d>clipped and moved text</div></div><div id=f><div id=g>${'<div>line</div>'.repeat(60)}</div></div>`;

async function draw(cell: [number, number], col: string, row: string) {
	const e = await createEngine(50, 20, undefined, cell);
	e.doc.addStyleSheet(css(col, row));
	e.parse(html);
	e.frame(0);
	const first = new TextDecoder().decode(e.frame(0));
	const colors: number[] = [];
	const hits: number[] = [];
	const carets: number[] = [];
	for (let y = 0; y < 20; y++) for (let x = 0; x < 50; x++) {
		colors.push(e.x.cellBg(x, y));
		hits.push(e.x.hit(x, y));
	}
	const texts: number[] = [];
	const walk = (n: number) => {
		for (let c = e.x.nodeFirst(n); c > 0; c = e.x.nodeNext(c)) {
			if (e.x.nodeKind(c) === 3) texts.push(c);
			walk(c);
		}
	};
	walk(0);
	for (const t of texts.slice(0, 8)) {
		e.x.caret(t, 2);
		e.frame(0);
		carets.push(e.x.caretAt());
	}
	return { first, grid: e.grid(), colors: colors.join(), hits: hits.join(), carets: carets.join() };
}

// A length a font size doesn't change.
const e = await createEngine(50, 20, undefined, [8, 16]);
e.doc.addStyleSheet('h1{font-size:2em;height:1lh;width:4rlh}');
e.parse('<body><h1></h1>');
e.frame(0);
const h1 = e.x.nodeFirst(e.x.nodeNext(e.x.nodeFirst(e.x.nodeFirst(0))));
let failed = 0;
const size = `${e.x.boxW(h1)} by ${e.x.boxH(h1)}`;
if (size !== '64 by 16') failed++;
console.log(`${failed ? 'FAIL' : 'ok  '} 1lh is a row in a larger font${failed ? `: got ${size}` : ''}`);

const px = await draw([1, 1], 'px', 'px');
const cells = await draw([8, 16], 'ch', 'lh');
for (const k of Object.keys(px) as (keyof typeof px)[]) {
	const ok = px[k] === cells[k];
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${k}`);
	if (!ok) console.log(`--- 1 by 1\n${px[k]}\n--- 8 by 16\n${cells[k]}`);
}
if (!px.grid.includes('line') || !/[1-9]/.test(px.carets)) throw new Error('the page draws too little to compare');
console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
