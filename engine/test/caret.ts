// The caret: the cell a text node's code-point offset lands on after layout, and the cursor bytes the engine's own
// diff writes for it. Run with --print to see every case.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html { display: block } body { display: block; margin: 0 } div { display: block } `;
const NK_TEXT = 3;
const decode = (b: Uint8Array) => new TextDecoder().decode(b);

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(`--- got\n${JSON.stringify(got)}\n--- want\n${JSON.stringify(want)}\n`);
}

// The nth text node in document order that isn't only whitespace, from the tree exports.
function textOf(e: any, nth: number): number {
	const x = e.x;
	const found: number[] = [];
	const walk = (n: number) => {
		for (let c = x.nodeFirst(n); c >= 0; c = x.nodeNext(c)) {
			if (x.nodeKind(c) === NK_TEXT) found.push(c);
			else walk(c);
		}
	};
	walk(0);
	return found[nth]!;
}

async function at(css: string, html: string, w: number, h: number, nth: number, offset: number) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	e.x.caret(textOf(e, nth), offset);
	e.frame(0);
	const c = e.x.caretAt();
	return c < 0 ? null : [c & 0xffff, c >> 16];
}

eq('sits on the code point at its offset', await at('', '<div class=a>Hello</div>', 6, 1, 0, 2), [2, 0]);
eq('steps over a wide character', await at('', '<div class=a>中hi</div>', 5, 1, 0, 1), [2, 0]);
eq('follows wrapping', await at('.a { width: 5px }', '<div class=a>hello world</div>', 5, 2, 0, 7), [1, 1]);
eq('a dropped space puts it at the next line\'s start', await at('.a { width: 5px }', '<div class=a>hello world</div>', 5, 2, 0, 5), [0, 1]);
eq('past the end, the cell after the last character', await at('', '<div class=a>Hi</div>', 4, 1, 0, 2), [2, 0]);
eq('collapsed whitespace maps to the next code point', await at('', '<div class=a>a   b</div>', 6, 1, 0, 2), [2, 0]);
eq('inside a run that starts mid-line', await at('.p { width: 7px }', '<div class=p>hello <span class=a>world</span></div>', 9, 3, 1, 2), [2, 1]);

{
	const e = await createEngine(4, 1);
	e.doc.addStyleSheet(BASE);
	e.parse('<div class=a>ABC</div>');
	const n = textOf(e, 0);
	const frames: string[] = [];
	for (const off of [1, 1, 2, -1, -1]) {
		e.x.caret(off < 0 ? -1 : n, Math.max(off, 0));
		frames.push(decode(e.frame(0)).replace(/^[\s\S]*?(\x1b\[\d+;\d+H\x1b\[\?25h|\x1b\[\d+;\d+H|\x1b\[\?25l)?$/, '$1'));
	}
	eq('shows the cursor once, moves it, and hides it once', frames, ['\x1b[1;2H\x1b[?25h', '', '\x1b[1;3H', '\x1b[?25l', '']);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
