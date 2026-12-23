// Positioned layout and translation, as pictures of the grid: relative offsets, absolute boxes against their
// containing block (insets, stretch, auto-margin centering, static position), fixed boxes escaping clips, z-index
// stacking, and translate()/translate percentages. Run with --print to see every case's picture.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;

async function picture(css: string, html: string, w = 24, h = 8): Promise<string> {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(`html { display: block } body { display: block; margin: 0 } ${css}`);
	e.parse(html);
	e.frame(0);
	return e.grid();
}

async function check(name: string, css: string, html: string, want: string, w?: number, h?: number) {
	const got = await picture(css, html, w, h);
	const exp = want.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map((l) => l.replace(/\|$/, '').replace(/\s+$/, '')).join('\n');
	const ok = got === exp;
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${got}\n--- want\n${exp}\n`);
}

const box = (c: string) => `width: 3px; height: 1px; color: ${c}`;

await check(
	'relative offset moves the box, not its siblings',
	`.a { position: relative; left: 2px; top: 1px } p { display: block; margin: 0 }`,
	`<p>one</p><p class=a>two</p><p>three</p>`,
	`
one

thtwo
`,
);

await check(
	'absolute insets against the nearest positioned ancestor',
	`.cb { position: relative; width: 10px; height: 4px; margin-left: 2px }
	 .tr { position: absolute; top: 0; right: 0 } .bl { position: absolute; bottom: 0; left: 1px }`,
	`<div class=cb><span class=tr>TR</span><span class=bl>BL</span></div>`,
	`
          TR
\n
   BL
`,
);

await check(
	'both insets stretch an auto width; auto margins center a sized box',
	`.cb { position: relative; width: 12px; height: 5px }
	 .s { position: absolute; left: 1px; right: 1px; top: 0; background-color: red; text-align: center }
	 .c { position: absolute; inset: 0; margin: auto; width: 4px; height: 1px }`,
	`<div class=cb><div class=s>wide</div><div class=c>mid</div></div>`,
	`
    wide

    mid
`,
);

await check(
	'an axis with both insets auto keeps its static position',
	`.cb { position: relative } p { display: block; margin: 0 } .a { position: absolute; left: 6px }`,
	`<div class=cb><p>first</p><span class=a>here</span><p>second</p></div>`,
	`
first
second|here
`.replace('second|here', 'second'.padEnd(6) + 'here'),
);

await check(
	'absolute boxes clip by their containing block; fixed ones escape every clip',
	`.clip { overflow: hidden; width: 6px; height: 2px; position: relative }
	 .a { position: absolute; left: 4px; top: 0; white-space: nowrap }
	 .f { position: fixed; left: 4px; top: 1px; white-space: nowrap }`,
	`<div class=clip><span class=a>abcdef</span><span class=f>fixed!</span></div>`,
	`
    ab
    fixed!
`,
);

await check(
	'z-index stacks positioned boxes; negative z-index goes under in-flow content',
	`.cb { position: relative; height: 3px }
	 .hi { position: absolute; top: 0; left: 0; z-index: 2 } .lo { position: absolute; top: 0; left: 0; z-index: 1 }
	 .under { position: absolute; top: 1px; left: 0; z-index: -1 } p { display: block; margin: 0 }`,
	`<div class=cb><span class=hi>HIGH</span><span class=lo>low.....</span><p>&nbsp;</p><p>flow</p><span class=under>under....</span></div>`,
	`
HIGH....
flowr....
`,
);

await check(
	'translate() and translate move by lengths and by percentages of the box',
	`.t1 { display: block; width: 4px; transform: translate(2px, 1px) } .t2 { display: block; width: 4px; translate: 100% }
	 p { display: block; margin: 0 }`,
	`<p class=t1>abcd</p><p class=t2>efgh</p><p>ijkl</p>`,
	`
|
  abefgh
ijkl
`,
);

await check(
	'calc(), min() and clamp() lengths resolve against their percentage basis',
	`div { position: absolute }
	.a { left: calc(50% - 2px); top: 0; width: min(6px, 25%) }
	.b { left: 0; top: clamp(1px, 50%, 10px) }
	.c { left: 8px; top: 0; height: calc(100% - 1px) }
	.c p { display: block; margin: 0; position: absolute; bottom: 0 }`,
	`<div class=a>abc</div><div class=b>b</div><div class=c><p>z</p></div>`,
	`
    abc
|
b       z
`,
	12,
	4,
);

// Cell coverage (renderer-spec §7.11): a box takes the cells whose centers it holds, its top and left edges included
// and its bottom and right ones not, so an edge exactly halfway into a cell takes that cell.
await check(
	'an edge halfway into a cell draws from that cell',
	`div { display: block } .r { position: relative; height: 3px } .p { position: absolute; top: 0.5px; left: 0 }`,
	`<div class=r><div class=p><div>a</div><div>b</div></div></div>`,
	`
a
b`,
	4,
	3,
);

await check(
	'a half-cell split gives the shared cell to the box that starts in it',
	`.f { display: flex; width: 41px } .f > div { display: block; flex: 1 1 0px }`,
	`<div class=f><div>L</div><div>R</div></div>`,
	`
L                   R`,
	41,
	1,
);

if (failed) {
	console.log(`${failed} failed`);
	process.exit(1);
}
console.log('all ok');
