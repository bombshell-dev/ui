// filter: blur(). Backgrounds fade at their edges, as shades in an ordered dither. In text, glyphs come apart into pieces and other letters of their run, more of them the wider the
// radius, and come back exact. Run with --print to see every case.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html { display: block } body { display: block; margin: 0; color: rgb(200 200 200) } div { display: block } `;

function check(name: string, ok: boolean, got: unknown = '') {
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(got);
}

async function engine(css: string, html: string, w = 40, h = 3) {
	const e = await createEngine(w, h, undefined, [8, 16]);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	return e;
}

function row(e: any, y = 0, w = 40): string {
	let s = '';
	for (let x = 0; x < w; x++) s += e.x.cellAttr(x, y) & 256 ? '' : String.fromCodePoint(e.x.cell(x, y) || 32);
	return s.trimEnd();
}
const TEXT = 'the quick brown fox jumps over it';
const differ = (a: string) => [...a].filter((c, i) => c !== TEXT[i]).length;

{
	const counts = [];
	for (const r of [0, 2, 4, 6, 8, 30]) {
		const e = await engine(`div { filter: blur(${r}px) }`, `<div>${TEXT}</div>`);
		e.frame(0);
		const s = row(e);
		if (print) console.log(String(r).padStart(4), s);
		counts.push(differ(s));
		check(`blur(${r}px) keeps the spaces and the length`, s.length === TEXT.length && [...TEXT].every((c, i) => (c === ' ') === (s[i] === ' ')), s);
	}
	check('nothing changes at 0, more at each radius', counts[0] === 0 && counts.slice(1, 5).every((n, i) => n > counts[i]!), counts);
	check('nearly every glyph is replaced at a cell and past it', counts[4]! >= 24 && counts[5] === counts[4], counts);
}

{
	const read = async (px: number, text: string) => {
		const e = await engine(`div { filter: blur(${px}px) }`, `<div>${text}</div>`);
		e.frame(0);
		return row(e);
	};
	const only = (s: string, set: string) => [...s].every((c) => set.includes(c));
	const [o, L] = [await read(3, 'o'.repeat(30)), await read(3, 'L'.repeat(30))];
	check('a letter others look like goes before one that stands out', [...o].some((c) => c !== 'o') && only(L, 'L'), [o, L]);
	check('and goes to those first', only(o, 'ounae'), o);
	const [T, low] = [await read(7.9, 'T'.repeat(30)), await read(7.9, '_'.repeat(30))];
	check('then to pieces of its shape', only(T, 'TI7f?▔╵└┘┴') && T.includes('▔') && only(low, '_,.;-▁╷╶╴┌┐') && low.includes('▁'), [T, low]);
	const mixed = await read(16, 'T'.repeat(15) + '_'.repeat(15));
	check('a wide blur takes from the letters around', only(mixed.slice(0, 12), '▔┴└┘') && only(mixed.slice(18), '╷┌┐╶') && !only(mixed.slice(13, 17), '▔┴└┘'), mixed);
}
{
	const css = 'div { filter: blur(5px) }';
	const [a, b] = [await engine(css, `<div>${TEXT}</div>`), await engine(css, `<p></p><div>${TEXT}</div>`)];
	a.frame(0);
	b.frame(0);
	check('equal styles paint alike', row(a) === row(b), [row(a), row(b)]);
	const kept = row(a);
	a.x.forceRebuild();
	a.frame(16);
	check('and hold still while nothing animates', row(a) === kept, [row(a), kept]);
}

{
	const e = await engine('div { filter: blur(30px) }', '<div>日本 ok</div>', 10);
	e.frame(0);
	check('wide glyphs stay whole', row(e, 0, 10).startsWith('日本 '), row(e, 0, 10));
}

{
	const e = await engine('section { display: block; filter: blur(3px) } .p { position: relative } div { filter: blur(3px) }', `<section><div>${TEXT}</div><div class=p>${TEXT}</div></section><div>${TEXT}</div>`);
	e.frame(0);
	const n = [0, 1, 2].map((y) => differ(row(e, y)));
	check('a blur inside a blur adds up, positioned or not, and ends with its box', n[0]! > n[2]! && n[1]! > n[2]! && n[2]! > 0, n);
}

{
	const css = 'div { filter: none; background: rgb(60 60 60); transition: filter 160ms linear } @starting-style { div { filter: blur(8px) } }';
	const e = await engine(css, `<div>${TEXT}</div>`);
	const full = await engine(css, `<div>${TEXT}</div>`);
	const seen: string[] = [];
	let same = true;
	for (let t = 0; t <= 240; t += 16) {
		// An animation starts on the frame after the one that makes it.
		e.frame(t);
		e.frame(t);
		full.frame(t);
		full.x.forceRebuild();
		full.frame(t);
		const cells = (x: any) => Array.from({ length: 40 }, (_, i) => [x.x.cell(i, 0), x.x.cellFg(i, 0), x.x.cellBg(i, 0), x.x.cellAttr(i, 0)]).join();
		same &&= cells(e) === cells(full);
		seen.push(row(e));
	}
	check('a transition from blur(8px) resolves the text', differ(seen[1]!) > 15 && seen.at(-1) === TEXT && differ(seen[7]!) < differ(seen[1]!), seen.join('\n'));
	check('it repaints as a full paint would', same, seen.join('\n'));
	check('it flickers on the way', new Set(seen).size >= 8, seen.join('\n'));
}

const shade = (c: string) => ' ░▒▓'.indexOf(c);
const box = (css: string, w = 24, h = 6) => engine(`body { background: rgb(0 0 0) } div { background: rgb(200 100 0); height: ${h}lh; ${css} }`, '<div></div>', w, h);
/** How much of each cell the box's color covers, in quarters. */
function cover(e: any, w: number, h: number): number[][] {
	return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => Math.max(0, shade(String.fromCodePoint(e.x.cell(x, y) || 32))) || (e.x.cellBg(x, y) >>> 0 === 0xffc86400 ? 4 : 0)));
}
{
	const total = [];
	for (const r of [0, 8, 16, 32, 64]) {
		const e = await box(`filter: blur(${r}px)`);
		e.frame(0);
		const c = cover(e, 24, 6);
		if (print) console.log(r, '\n' + c.map((l) => l.map((n) => ' ░▒▓█'[n]).join('')).join('\n'));
		total.push(c.flat().reduce((a, b) => a + b));
		if (r === 8) check('a blurred background is whole inside and fades at its edges', c[3]![12] === 4 && c[0]![0]! < 4 && c[3]![0]! <= 4 && c[0]!.some((n) => n < 4), c);
	}
	check('and thins out as the radius grows', total[0] === 24 * 6 * 4 && total.slice(1).every((n, i) => n < total[i]!) && total[4]! > 0, total);
}
{
	const e = await engine('body { background: rgb(0 0 0) } div { background: rgb(200 100 0); filter: blur(4ch) }', '<div>\u3000ok</div>', 12, 1);
	e.frame(0);
	const bgs = [2, 3].map((x) => e.x.cellBg(x, 0) & 0xffffff);
	check('text on it gets the shade as a color', bgs.every((c) => c !== 0 && c !== 0xc86400), bgs.map((c) => c.toString(16)));
}
{
	const e = await engine('body { background: rgb(0 0 0) } p { margin: 0; display: block } div { position: absolute; top: 0; left: 0; width: 8ch; height: 1lh; background: rgb(200 100 0 / 0.5); filter: blur(4ch) }', '<p>under it</p><div></div>', 12, 1);
	e.frame(0);
	check('a translucent one keeps the text beneath it', row(e, 0, 12) === 'under it'.replace(' ', row(e, 0, 12)[5]!), row(e, 0, 12));
}

{
	const html = `<div>the <i>quick <b>brown</b></i> fox jumps over it</div>`;
	const read = async (css: string) => {
		const e = await engine(css, html);
		e.frame(0);
		return row(e);
	};
	const kept = (s: string, from: number, to: number) => s.slice(from, to) === TEXT.slice(from, to);
	const one = await read('b { filter: blur(8px) }');
	check('a blur on an inline element blurs its own text only', kept(one, 0, 10) && !kept(one, 10, 15) && kept(one, 15, 33), one);
	const [half, both] = [await read('i { filter: blur(4px) }'), await read('i, b { filter: blur(4px) }')];
	const gone = (s: string) => [...s.slice(10, 15)].filter((c, i) => c !== 'brown'[i]).length;
	check('and adds up with the ones around it', gone(both) === 5 && gone(half) < 5, [half, both]);
	const flex = await read('div { display: flex } i { filter: blur(4px) }');
	const block = await read('div { display: flex } i { display: block; filter: blur(4px) }');
	check('an inline element that makes a box counts once', flex === block, [flex, block]);
	const e = await engine('b { filter: blur(8px); transition: filter 80ms linear } @starting-style { b { filter: none } }', html);
	const full = await engine('b { filter: blur(8px); transition: filter 80ms linear } @starting-style { b { filter: none } }', html);
	let same = true;
	for (let t = 0; t <= 120; t += 8) {
		e.frame(t);
		e.frame(t);
		full.frame(t);
		full.x.forceRebuild();
		full.frame(t);
		same &&= row(e) === row(full);
	}
	check('and repaints as a full paint would', same && !kept(row(e), 10, 15), row(e));
}
{
	const e = await engine('div { filter: blur() brightness(0.5) }', `<div>${TEXT}</div>`);
	e.frame(0);
	check('blur() without a radius, and other filters, change nothing', row(e) === TEXT, row(e));
}

console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
