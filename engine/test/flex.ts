// Flex layout as pictures of the grid: auto margins on the main and cross axes. Run with --print to see every case's
// picture.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;

async function picture(css: string, html: string, w: number, h: number): Promise<string> {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(`html { display: block } body { display: block; margin: 0 } div { display: block } ${css}`);
	e.parse(html);
	e.frame(0);
	return e.grid();
}

async function check(name: string, css: string, html: string, want: string, size: { w: number; h: number }) {
	const got = await picture(css, html, size.w, size.h);
	const exp = want.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map((l) => l.replace(/\|$/, '').replace(/\s+$/, '')).join('\n');
	const ok = got === exp;
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${got}\n--- want\n${exp}\n`);
}

const column = `.f { display: flex; flex-direction: column; height: 5px }`;
const row = `.f { display: flex; width: 11px }`;

await check(
	'column: margin-top: auto pushes an item to the bottom',
	`${column} .push { margin-top: auto }`,
	`<div class=f><div>a</div><div class=push>z</div></div>`,
	`
a
|
|
|
z`,
	{ w: 12, h: 5 },
);

await check(
	'column: auto margins on both ends center an item',
	`${column} .mid { margin: auto 0 }`,
	`<div class=f><div class=mid>m</div></div>`,
	`
|
|
m`,
	{ w: 12, h: 5 },
);

await check(
	'row: margin-left: auto pushes an item to the end',
	`${row} .push { margin-left: auto }`,
	`<div class=f><div>ab</div><div class=push>z</div></div>`,
	`
ab        z`,
	{ w: 12, h: 2 },
);

await check(
	'row: free space splits evenly between auto margins',
	`${row} .push { margin-left: auto }`,
	`<div class=f><div>a</div><div class=push>b</div><div class=push>c</div></div>`,
	`
a    b    c`,
	{ w: 12, h: 2 },
);

await check(
	'row: auto margins take the free space before justify-content does',
	`${row} .f { justify-content: center } .push { margin-left: auto }`,
	`<div class=f><div>a</div><div class=push>z</div></div>`,
	`
a         z`,
	{ w: 12, h: 2 },
);

await check(
	'row: auto cross-axis margins center an item instead of stretching it',
	`.f { display: flex; height: 3px } .mid { margin: auto 0 }`,
	`<div class=f><div>a</div><div class=mid>m</div></div>`,
	`
a
 m`,
	{ w: 12, h: 3 },
);

await check(
	'column: auto cross-axis margins center an item at its content width',
	`${column} .mid { margin: 0 auto }`,
	`<div class=f><div class=mid>xy</div></div>`,
	`
     xy`,
	{ w: 12, h: 5 },
);

if (failed) {
	console.log(`${failed} failed`);
	process.exit(1);
}
console.log('all ok');
