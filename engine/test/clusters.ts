// Lines never end inside a grapheme cluster, checked against Intl.Segmenter: pictures of common cases, every code point
// before and after a letter, and random text at every width.
import { createEngine } from './engine.ts';

let failed = 0;
const BASE = 'html { display: block } body { display: block; margin: 0 } div { display: block }';
const ANYWHERE = 'overflow-wrap: anywhere';
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const clusters = (text: string) => Array.from(segmenter.segment(text), ({ segment }) => segment);

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok) console.log(`     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`);
}

async function engine(css: string, html: string, w: number, h: number) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	e.frame(0);
	return e;
}

/** The text on each row, with its marks. */
function rows(e: any, w: number, h: number): string[] {
	const out = [];
	for (let y = 0; y < h; y++) {
		let s = '';
		for (let x = 0; x < w; x++) {
			if (e.x.cellAttr(x, y) & 256) continue;
			s += String.fromCodePoint(e.x.cell(x, y) || 32);
			for (let k = 0; k < e.x.cellMarks(x, y); k++) s += String.fromCodePoint(e.x.cellMark(x, y, k));
		}
		if (s.trim()) out.push(s.trimEnd());
	}
	return out;
}

const ZWJ = '\u200d';
const CASES: [name: string, width: number, css: string, html: string, want: string[]][] = [
	['a skin tone stays with its emoji', 2, '', '👍🏽', ['👍🏽']],
	['and takes it to the next line', 3, '', 'a👍🏽', ['a', '👍🏽']],
	['a line may end between emoji with skin tones', 4, '', '👍🏽👍🏽', ['👍🏽', '👍🏽']],
	['a flag stays whole where any character may end a line', 1, ANYWHERE, '🇫🇷', ['🇫🇷']],
	['and a line may end between flags', 3, ANYWHERE, '🇫🇷🇩🇪', ['🇫🇷', '🇩🇪']],
	['a joined emoji stays whole', 2, ANYWHERE, `👨${ZWJ}👩${ZWJ}👧b`, [`👨${ZWJ}👩${ZWJ}👧`, 'b']],
	['a mark stays with a letter wider than the line', 1, ANYWHERE, '漢\u0301b', ['漢\u0301', 'b']],
	['a syllable in letters stays whole', 2, '', '\u1112\u1161\u11ab\u1112\u1161\u11ab', ['\u1112\u1161\u11ab', '\u1112\u1161\u11ab']],
	['a vowel sign and a conjunct stay whole', 1, ANYWHERE, 'क्षिक', ['क्षि', 'क']],
	['an emoji keeps a skin tone in another element', 3, '', 'a<b>👍</b><i>🏽</i>', ['a', '👍🏽']],
	['and one that opens where any character may end a line', 3, ANYWHERE, 'ab<b>👍</b><i>🏽</i>', ['ab', '👍🏽']],
	['line-break: anywhere', 1, 'line-break: anywhere', 'e\u0301👍🏽b', ['e\u0301', '👍🏽', 'b']],
	['word-break: break-all', 1, 'word-break: break-all', 'a👍🏽b', ['a', '👍🏽', 'b']],
	['a line may end after a space before a lone skin tone', 1, '', 'a 🏽', ['a', '🏽']],
];
for (const [name, width, css, html, want] of CASES) {
	const e = await engine(`#p { width: ${width}px; ${css} }`, `<div id=p>${html}</div>`, 16, 8);
	eq(name, rows(e, 16, 8), want);
}
for (const [html, want] of [['👍🏽', 4], ['a<b>👍</b><i>🏽</i>b', 4], [`👨${ZWJ}👩b`, 4], ['ab', 1]] as const) {
	const e = await engine(`#p { width: min-content; ${ANYWHERE} }`, `<div id=p>${html}</div>`, 16, 8);
	eq(`min-content of ${html} is its widest cluster`, e.x.boxW(e.doc.querySelector(0, '#p')), want);
}
{
	// The run's text ends in an element that is still open.
	const e = await engine(`#p { width: min-content; ${ANYWHERE} }`, '<div id=p><b>a<i><div>b</div></i></b></div>', 4, 4);
	eq('an element that a block splits', rows(e, 4, 4), ['a', 'b']);
}

// Zero-width characters that aren't part of a cluster stay with the one before them all the same: a line that started
// with one would look no different.
{
	const chars: string[] = [];
	const { x } = await createEngine(1, 1);
	for (let c = 0xa1; c < 0x20000; c++) {
		if ((c >= 0xd800 && c < 0xf900) || (c >= 0x3400 && c < 0xa000) || /[\p{Cn}\s\xad\u200b]/u.test(String.fromCodePoint(c))) continue;
		if (x.wcwidth(c) > 0 || clusters(`a${String.fromCodePoint(c)}`).length === 1) chars.push(String.fromCodePoint(c));
	}
	const wrong: string[] = [];
	for (let i = 0; i < chars.length; i += 2000) {
		const some = chars.slice(i, i + 2000);
		const e = await engine(`div { width: 1px; ${ANYWHERE} }`, some.map((c) => `<div>a${c}</div><div>${c}a</div>`).join(''), 4, 4);
		const boxes = e.doc.querySelectorAll(0, 'div');
		for (const [k, c] of some.entries()) {
			const got = [e.x.boxH(boxes[k * 2]), e.x.boxH(boxes[k * 2 + 1])];
			// A mark alone takes no cells, so what follows it fits beside it.
			const want = [clusters(`a${c}`).length, x.wcwidth(c.codePointAt(0)) ? clusters(`${c}a`).length : 1];
			if (`${got}` !== `${want}`) wrong.push(`U+${c.codePointAt(0)!.toString(16)} ${got} not ${want}`);
		}
	}
	eq(`${chars.length} code points beside a letter`, wrong.slice(0, 20), []);
}

{
	const PARTS = ['a', 'é', 'e\u0301', '漢', '한', '\u1112\u1161\u11ab', '\u1112\u1161', '한\u11ab', '👍', '👍🏽', '🏽', '🇫🇷', '🇩', '❤️', '1️⃣', `👨${ZWJ}👩${ZWJ}👧`, `👩🏽${ZWJ}💻`, 'क्षि', 'কা', 'กำ', '\u0600١', '.', '「', '-'];
	let seed = 1;
	const random = (n: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16) % n;
	const { x } = await createEngine(1, 1);
	const cells = (t: string) => Array.from(t).reduce((n, c) => n + Math.max(0, x.wcwidth(c.codePointAt(0))), 0);
	// Paint only draws a mark that is in its letter's element.
	const wrong: string[] = [];
	let lines = 0;
	for (let i = 0; i < 1500; i++) {
		const text = Array.from({ length: 2 + random(7) }, () => PARTS[random(PARTS.length)]).join('');
		const split = random(3) === 0;
		const html = split ? text.replace(/.[\p{M}\u200d]*/gu, (c) => (random(3) ? c : `<b>${c}</b>`)) : text;
		const css = ['', ANYWHERE, 'line-break: anywhere', 'word-break: break-all'][i % 4]!;
		const width = 1 + random(9);
		const got = rows(await engine(`#p { width: ${width}px; ${css} }`, `<div id=p>${html}</div>`, 60, 40), 60, 40);
		lines += got.length;
		const ends = new Set([0]);
		let at = 0;
		for (const c of clusters(text)) ends.add((at += c.length));
		at = 0;
		let bad = got.join('') !== text;
		for (const [k, row] of got.entries()) {
			at += row.length;
			bad ||= !ends.has(at);
			// Nor does it end sooner than it has to.
			if (css === 'line-break: anywhere' && k < got.length - 1) bad ||= cells(row) + cells(clusters(text.slice(at))[0]!) <= width;
		}
		if (bad) wrong.push(`${width} "${css}" ${html}: ${got.join(' | ')}`);
	}
	eq(`1500 random texts, ${lines} lines`, wrong.slice(0, 10), []);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
