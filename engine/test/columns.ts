// How a box split between columns paints, as pictures of the grid: its background and side borders in every piece, its
// top border only in the first and its bottom border only in the last, and the rules between columns. Run with --print
// to see every case's picture.
import { createEngine } from './engine.ts';

let failed = 0;

async function check(name: string, css: string, html: string, want: string) {
	const e = await createEngine(24, 6);
	e.doc.addStyleSheet(`html, body, div { display: block; margin: 0 } ${css}`);
	e.parse(html);
	e.frame(0);
	const got = Array.from({ length: 6 }, (_, y) => Array.from({ length: 24 }, (_, x) => {
		const c = e.x.cell(x, y) || 32;
		return c === 32 && e.x.cellBg(x, y) !== e.x.cellBg(23, 5) ? '#' : String.fromCodePoint(c);
	}).join('').trimEnd()).join('\n').trimEnd();
	const ok = got === want.slice(1);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || process.argv.includes('--print')) console.log(`--- got\n${got}\n--- want\n${want}\n`);
}

const p = '#p { width: 15px; columns: 3; column-gap: 3px; height: 3px; column-fill: auto }';

await check('a split box: borders open at the breaks', `${p} #a { border: 1px solid; height: 5px }`, '<div id=p><div id=a>a</div></div>', `
┌─┐   │ │   └─┘
│a│   │ │
│ │   │ │`);

await check('its background leaves the gaps alone', `${p} #a { height: 5px; background-color: red }`, '<div id=p><div id=a>a</div></div>', `
a##   ###
###   ###
###`);

await check('rules between columns with content', `${p} #p { column-rule: 1px solid }`, '<div id=p>a b c d e f g h i j k l</div>', `
a b │ g h
c d │ i j
e f │ k l`);

await check('rules on both sides of a spanner', '#p { width: 9px; columns: 2; column-gap: 3px; orphans: 1; widows: 1; column-rule: 1px solid } #s { column-span: all }', '<div id=p>a b c d<div id=s>spanner</div>e f g h</div>', `
a b │ c d
spanner
e f │ g h`);

process.exit(failed ? 1 : 0);
