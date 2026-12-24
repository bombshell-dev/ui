// Generated content: ::before and ::after. They have no box to compare of their own, so each case reads the size and
// place of the elements around and after them.
import type { Case } from './case.ts';

const P = '<div id=p><span id=s>ab</span> cd</div><div id=q>q</div>';
const before = (css: string) => `#p{width:20px}#p::before{${css}}`;
const after = (css: string) => `#p{width:20px}#p::after{${css}}`;

export const cases: Case[] = [
	...['inline', 'inline-block', 'block', 'flex', 'inline-flex', 'none', 'contents'].flatMap((d): Case[] => [
		['display', `::before ${d}`, before(`content:'xyz';display:${d}`), P],
		['display', `::before ${d} with a size`, before(`content:'xyz';display:${d};width:5px;height:2px;padding:1px;margin:0 1px`), P],
		['display', `::after ${d}`, after(`content:'xyz';display:${d};width:5px;height:2px`), P],
		['display', `::before ${d} empty`, before(`content:'';display:${d}`), P],
		['display', `::before ${d} empty with a size`, before(`content:'';display:${d};width:5px;height:2px`), P],
		['display', `::before ${d} as a flex item`, `#p{display:flex;gap:1px}${before(`content:'xyz';display:${d}`)}`, P],
	]),
	['content', 'none', before('content:none;display:block;height:3px'), P],
	['content', 'normal', before('content:normal;display:block;height:3px'), P],
	['content', 'missing', before('display:block;height:3px'), P],
	['content', 'several strings', before(`content:'ab' "c" 'def'`), P],
	['content', 'alternative text', before(`content:'ab' / 'something longer'`), P],
	['content', 'escapes', before(`content:'\\25a1 \\0000a0x'`), P],
	['content', 'wide characters', before(`content:'中中'`), P],
	['content', 'attr()', before('content:attr(title)'), P.replace('id=p', 'id=p title="a title"')],
	['content', 'attr() that is missing', before('content:attr(title)'), P],
	['content', 'attr() between strings', before(`content:'[' attr(title) ']'`), P.replace('id=p', 'id=p title=t')],
	['content', 'attr() as a length', before(`content:'x';display:block;width:3px;height:attr(rows px, 2px)`), P.replace('id=p', 'id=p rows=4')],
	['content', 'attr() as a length, fallback', before(`content:'x';display:block;width:3px;height:attr(rows px, 2px)`), P],
	['white space', 'collapses into the text around it', before(`content:' x '`), '<div id=p> <span id=s>ab</span> cd</div>'],
	['white space', 'only spaces', before(`content:'  '`), P],
	['white space', 'pre', before(`content:'  x\\A  y  ';white-space:pre`), P],
	['white space', 'a newline collapses', before(`content:'x\\A y'`), P],
	['white space', 'wraps', before(`content:'some words that are too long for a line '`), P],
	['white space', 'nowrap', before(`content:'some words that are too long ';white-space:nowrap`), P],
	['inheritance', 'white-space comes from the element', `#p{white-space:pre}${before(`content:'a  b'`)}`, P],
	['inheritance', 'explicit inherit', `#p{height:3px;padding:1px}${before(`content:'x';display:block;height:inherit;padding:inherit`)}`, P],
	['inheritance', 'custom properties', `#p{--w:7px}${before(`content:'';display:inline-block;width:var(--w)`)}`, P],
	['inheritance', 'percentages are of the element', before(`content:'';display:block;width:50%;height:1px;margin-left:25%`), P],
	['position', 'absolute', `#p{position:relative}${before(`content:'x';position:absolute;top:1px;left:1px`)}`, P],
	['position', 'absolute without insets', after(`content:'x';position:absolute`), P],
	['position', 'relative, giving the baseline', `#s{display:inline-block}#s::after{content:'x';display:block;position:relative;top:2px}`, P],
	['position', 'relative', before(`content:'x';position:relative;left:3px`), P],
	['both', 'on one element', `${before(`content:'<<'`)}#p::after{content:'>>'}`, P],
	['both', 'around nothing', `${before(`content:'<<'`)}#p::after{content:'>>'}`, '<div id=p></div><div id=q>q</div>'],
	['both', 'blocks', `${before(`content:'a';display:block`)}#p::after{content:'b';display:block}`, P],
	['both', 'on every element', `*::before{content:'<'}*::after{content:'>'}`, '<div id=p>a <span id=s>b <i id=i>c</i></span></div><div id=q>q</div>'],
	['both', 'as flex items', `#p{display:flex;width:20px}#p::before{content:'a'}#p::after{content:'b';margin-left:auto}`, '<div id=p><span id=s>x</span></div>'],
	['both', 'ordered flex items', `#p{display:flex;flex-direction:column}#p::before{content:'a';height:2px}#p::after{content:'b';flex-grow:1}`, '<div id=p style="height:9px"><span id=s>x</span></div>'],
	['inline', 'on a span', `#s::before{content:'<<'}#s::after{content:'>>'}`, P],
	['inline', 'on a span, padded box inside', `#s::before{content:'<<';display:inline-block;padding:0 1px}`, P],
	['inline', 'alone in a span', `#s::before{content:'xyz'}`, '<div id=p>a<span id=s></span>b<span id=t>c</span></div>'],
	['inline', 'on an inline-block', `#s{display:inline-block}#s::before{content:'xyz';display:block}`, P],
	['inline', 'on a contents element', `.c{display:contents}.c::before{content:'xyz'}.c::after{content:'!'}`, '<div id=p>a<div class=c><span id=s>b</span></div><span id=t>c</span></div>'],
	['selectors', 'reset without content', `div,::before,::after{box-sizing:border-box;display:block;padding:1px}`, P],
	['selectors', 'one colon', `#p:before{content:'xyz'}`, P],
	['selectors', 'nested', `#p{&::before{content:'xyz'}}`, P],
	['selectors', 'after a pseudo-class', `div:first-of-type::before{content:'xyz'}`, P],
	['shrink to fit', 'counts it', `#p{display:inline-block}#p::before{content:'some '}#p::after{content:' words'}`, '<div id=p>x</div>'],
];

/** Not laid out for any element: padding, borders and margins of inline boxes, and preserved spaces that start a line. */
export const gaps = new Set(['::before inline with a size', 'pre']);

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: () => string) => (r(100) < p ? v() : '');
	// Both pseudo-elements read their style from custom properties, so that a new style attribute changes them.
	const rule = (el: string, v: string) =>
		`.g::${el}{content:var(--${v}c,none);display:var(--${v}d,inline);position:var(--${v}p,static);width:var(--${v}w,auto);height:var(--${v}h,auto);padding:var(--${v}q,0);margin:var(--${v}m,0);top:var(--${v}t,auto);overflow:var(--${v}o,visible)}`;
	// The atoms and valign groups cover where a baseline is.
	const css = `.g,.g::before,.g::after{vertical-align:top}${rule('before', 'b')}${rule('after', 'a')}`;
	const reset = ['b', 'a'].map((v) => `--${v}c:none;--${v}d:inline;--${v}p:static;--${v}w:auto;--${v}h:auto;--${v}q:0;--${v}m:0;--${v}t:auto;--${v}o:visible;`).join('');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const words = () => Array.from({ length: 1 + r(4) }, () => 'abcdefgh'.slice(0, 1 + r(6))).join(' ');
		const pseudo = (v: string) => {
			const d = pick('inline', 'inline', 'inline-block', 'block', 'flex', 'none');
			return `--${v}c:${pick(`'${words()}'`, `'${words()}'`, "''", 'none', `'a' '${words()}' / 'alt'`)};--${v}d:${d};` +
				some(20, () => `--${v}p:${pick('absolute', 'relative')};--${v}t:${r(3)}px;`) +
				some(30, () => `--${v}w:${2 + r(10)}px;`) + some(30, () => `--${v}h:${1 + r(3)}px;`) +
				// Neither padding on an inline box nor margins that collapse are laid out yet.
				(d === 'inline' ? '' : some(20, () => `--${v}q:${r(2)}px ${r(3)}px;`) + some(20, () => `--${v}m:0 ${r(2)}px;`)) +
				some(10, () => `--${v}o:hidden;`);
		};
		const node = (depth: number): string => {
			const n = `n${id++}`;
			// Custom properties inherit: each element resets its parent's first.
			const style = `${reset}display:${pick('block', 'block', 'inline-block', 'flex')};${some(70, () => pseudo('b'))}${some(50, () => pseudo('a'))}` +
				`${some(25, () => `width:${6 + r(20)}px;`)}${some(20, () => 'position:relative;')}${some(15, () => 'overflow:hidden;')}${some(15, () => 'white-space:nowrap;')}`;
			const inside = depth > 2 ? words() : Array.from({ length: r(4) }, () => (r(3) ? node(depth + 1) : words())).join(pick(' ', ''));
			return `<div class=g id=${n} style="${style}">${inside}</div>`;
		};
		return ['generated', `#${seed}.${k}`, css, `<div id=root style="width:${10 + r(40)}px">${node(0)}${node(0)}</div>`];
	});
}
