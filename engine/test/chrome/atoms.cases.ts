// Atomic boxes in lines of text: inline-block and inline-flex, and content sizing keywords.
import type { Case } from './case.ts';

const ib = 'i{display:inline-block}';
export const cases: Case[] = [
	['inline-block', 'between words', `${ib}i{width:4px;height:3px}`, '<div id=p>ab <span id=s>cd</span> <i id=a></i> <span id=t>ef</span></div>'],
	['inline-block', 'wraps to the next line', `${ib}#p{width:12px}i{width:5px;height:2px}`, '<div id=p>abcd <i id=a></i><i id=b></i> <span id=t>ef</span></div>'],
	['inline-block', 'shrinks to fit its text', `${ib}#p{width:20px}`, '<div id=p><i id=a>one two</i> <i id=b>three four five six seven</i></div>'],
	['inline-block', 'baseline is its last line', `${ib}i{width:3px}`, '<div id=p><span id=s>x</span><i id=a>aa bb cc</i><span id=t>y</span></div>'],
	['inline-block', 'clipped sits on its margin edge', `${ib}i{width:3px;overflow:hidden;margin:1px}`, '<div id=p><span id=s>x</span><i id=a>aa bb</i></div>'],
	['inline-block', 'padding, border and margin', `${ib}i{padding:1px 2px;border:1px solid;margin:0 1px}`, '<div id=p><span id=s>x</span><i id=a>ab</i><span id=t>y</span></div>'],
	['inline-block', 'percentage width', `${ib}#p{width:40px}i{width:25%}`, '<div id=p><i id=a>a</i><i id=b>b</i></div>'],
	['inline-block', 'nested', `${ib}`, '<div id=p>a <i id=a>b <i id=b style="width:3px;height:2px"></i> <span id=s>c</span></i> <span id=t>d</span></div>'],
	['inline-block', 'in a span', `${ib}i{width:4px;height:2px}`, '<div id=p>a <span id=s>b <i id=a></i> c</span> d</div>'],
	['inline-block', 'text-align center', `${ib}#p{width:20px;text-align:center}i{width:4px;height:2px}`, '<div id=p><i id=a></i></div>'],
	['inline-block', 'in a shrink-to-fit parent', `${ib}#p{display:flex}i{width:4px;height:2px}`, '<div id=p><div id=q>ab <i id=a></i></div></div>'],
	['inline-block', 'nowrap keeps the line', `${ib}#p{width:8px;white-space:nowrap}i{width:5px;height:1px}`, '<div id=p><i id=a></i><i id=b></i></div>'],
	['inline-flex', 'items in a line', '#a{display:inline-flex;gap:1px}#a>*{width:3px;height:2px}', '<div id=p><span id=s>x</span> <span id=a><b id=b></b><b id=c></b></span> <span id=t>y</span></div>'],
	['inline-flex', 'sits on its first baseline', '#a{display:inline-flex;flex-direction:column}', '<div id=p><span id=s>x</span><span id=a><b id=b>one</b><b id=c>two</b></span></div>'],
	['flex', 'inline children become items', '#p{display:flex;gap:2px}', '<div id=p><span id=a>ab</span><span id=b>cd</span></div>'],
	['out of flow', 'absolute box in the middle of a line', '#a{position:absolute;width:2px;height:1px}', '<div id=p>ab <span id=a></span><span id=s>cd</span> ef</div>'],
	...['min-content', 'max-content', 'fit-content'].flatMap((v): Case[] => [
		['sizing', `width: ${v}`, `#p{width:20px}#a{width:${v};padding:0 1px}`, '<div id=p><div id=a>some words that are long</div></div>'],
		['sizing', `max-width: ${v}`, `#p{width:20px}#a{max-width:${v}}`, '<div id=p><div id=a>some words that are long</div></div>'],
		['sizing', `min-width: ${v}`, `#p{width:20px}#a{width:2px;min-width:${v}}`, '<div id=p><div id=a>some words</div></div>'],
		['sizing', `flex-basis: ${v}`, `#p{display:flex;width:40px}#a{flex:0 0 ${v}}`, '<div id=p><div id=a>some words</div><div id=b>x</div></div>'],
		['sizing', `absolute width: ${v}`, `#p{position:relative;width:20px;height:5px}#a{position:absolute;width:${v}}`, '<div id=p><div id=a>some words that are long</div></div>'],
	]),
];

export function generated(count: number, seed = 1, valign = false): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: string) => (r(100) < p ? v : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const words = () => Array.from({ length: 1 + r(5) }, () => 'abcdefgh'.slice(0, 1 + r(8))).join(' ');
		const inline = (depth: number): string => {
			const n = `n${id++}`;
			if (depth > 2 || r(3) === 0) return `<span id=${n}>${words()}</span>`;
			const d = pick('inline-block', 'inline-block', 'inline-flex');
			const style = `display:${d};${some(40, `width:${3 + r(12)}px;`)}${some(30, `height:${1 + r(4)}px;`)}${some(30, `padding:${r(2)}px ${r(3)}px;`)}${some(25, `margin:${r(2)}px ${r(2)}px;`)}${some(15, 'overflow:hidden;')}${valign ? some(40, `vertical-align:${pick('top', 'bottom', 'baseline', '1px', '-2px')};`) : ''}`;
			return `<span id=${n} style="${style}">${some(60, words())}${Array.from({ length: r(3) }, () => inline(depth + 1)).join(pick(' ', ''))}</span>`;
		};
		const style = `width:${8 + r(40)}px;${some(20, 'white-space:nowrap;')}`;
		return ['generated', `#${seed}.${k}`, '', `<div id=root style="${style}">${Array.from({ length: 2 + r(4) }, () => inline(0)).join(pick(' ', ' ', ''))}</div>`];
	});
}
