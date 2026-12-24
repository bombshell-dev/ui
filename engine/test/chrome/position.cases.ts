// Where positioned boxes land: the static position of out-of-flow flex children, and sticky boxes before any scrolling.
import type { Case } from './case.ts';

const flex = (name: string, p: string, a: string): Case => ['static', name, `#p{display:flex;height:10px;width:40px;padding:1px 2px;${p}}#a{position:absolute;width:10px;height:2px;${a}}`, '<div id=p><div id=a></div><div id=b>x</div></div>'];
const st = (name: string, css: string, html: string): Case => ['sticky', name, css, html];

const align = ['center', 'end', 'start', 'flex-end', 'flex-start', 'stretch', 'baseline', 'last baseline'];
const justify = ['center', 'end', 'start', 'flex-end', 'flex-start', 'left', 'right', 'space-between', 'space-around', 'space-evenly'];

const room = (css: string): Case => ['room', css || 'none', `#p{position:relative;width:20px}#q{margin-left:8px;width:8px;height:3px}#a{position:absolute}${css}`, '<div id=p><div id=q><div id=a>abc abcd ab abcd</div></div></div>'];

export const cases: Case[] = [
	...['', '#a{justify-self:center}', '#a{justify-self:end}', '#q{display:flex}', '#q{display:flex;justify-content:center}', '#q{display:flex;justify-content:end}', '#q{display:flex;flex-direction:column;align-items:center}', '#q{display:grid;justify-items:center}', '#q{display:grid;justify-items:end}', '#q{display:grid}', '#a{margin-left:3px}', '#a{width:fit-content}', '#a{width:-webkit-fill-available}', '#a{right:0}', '#q{margin-left:-3px}', '#q{margin-left:30px}', '#q{margin-left:-3px}#a{justify-self:end}'].map(room),
	...['row', 'row-reverse', 'column', 'column-reverse'].flatMap((d) => [
		...align.map((a) => flex(`${d}, align-items: ${a}`, `flex-direction:${d};align-items:${a}`, '')),
		...justify.map((j) => flex(`${d}, justify-content: ${j}`, `flex-direction:${d};justify-content:${j}`, '')),
		flex(`${d}, too large`, `flex-direction:${d};justify-content:center;align-items:center`, 'width:60px;height:14px'),
		flex(`${d}, too large, space-around`, `flex-direction:${d};justify-content:space-around`, 'width:60px;height:14px'),
	]),
	...['center', 'flex-end', 'stretch'].map((a) => flex(`wrap-reverse, align-items: ${a}`, `flex-wrap:wrap-reverse;align-items:${a}`, '')),
	flex('wrap, align-content', 'flex-wrap:wrap;align-content:center', ''),
	flex('align-self', 'align-items:center', 'align-self:flex-end'),
	flex('with margins', 'align-items:center;justify-content:center', 'margin:1px 0 0 3px'),
	flex('with auto margins', 'align-items:center;justify-content:center', 'margin:auto'),
	flex('one inset', 'align-items:center;justify-content:center', 'left:1px'),
	flex('contained by its parent', 'align-items:center;justify-content:center;position:relative;border:1px solid', ''),
	flex('fixed', 'align-items:center;justify-content:center', 'position:fixed'),
	...['center', 'end', 'stretch'].flatMap((k): Case[] => [
		['static', `in a block, align-self: ${k}`, `#s{height:3px}#a{position:absolute;align-self:${k};height:2px;width:4px}`, '<div id=p><div id=s></div><div id=a></div></div>'],
		['static', `in a block, justify-self: ${k}`, `#s{height:3px}#a{position:absolute;justify-self:${k};height:2px;width:4px}`, '<div id=p><div id=s></div><div id=a></div></div>'],
		['static', `in a block, align-items: ${k}`, `#p{align-items:${k};justify-items:${k}}#s{height:3px}#a{position:absolute;height:2px;width:4px}`, '<div id=p><div id=s></div><div id=a></div></div>'],
		['static', `after text, aligned ${k}`, `#a{position:absolute;align-self:${k};justify-self:${k};height:2px;width:4px}`, '<div id=p>ab<div id=a></div></div>'],
		['static', `in text, aligned ${k}`, `#a{position:absolute;align-self:${k};justify-self:${k};height:2px;width:4px}`, '<div id=p>ab<b id=a></b></div>'],
	]),
	st('below its inset', '#s{height:5px}#a{position:sticky;top:1px;height:2px}', '<div id=s></div><div id=a></div>'),
	st('above its inset', '#p{height:10px;overflow:auto}#a{position:sticky;top:3px;height:2px}#b{height:4px}', '<div id=p><div id=a></div><div id=b></div></div>'),
	st('stays in its container', '#p{height:10px;overflow:auto}#q{height:4px}#a{position:sticky;top:3px;height:2px}', '<div id=p><div id=q><div id=a></div></div><div id=b>x</div></div>'),
	st('stays in it with margins', '#p{height:10px;overflow:auto}#q{height:6px;border:1px solid}#a{position:sticky;top:5px;height:1px;margin:1px}', '<div id=p><div id=q><div id=a></div></div><div id=b>x</div></div>'),
	st('at the bottom of a list', '#p{height:5px;overflow:auto}#a{position:sticky;bottom:0;height:1px}i{display:block;height:3px}', '<div id=p><i id=b></i><i id=c></i><i id=d></i><div id=a></div></div>'),
	st('at the bottom, short list', '#p{height:9px;overflow:auto}#a{position:sticky;bottom:0;height:1px}i{display:block;height:3px}', '<div id=p><i id=b></i><div id=a></div></div>'),
	st('at the bottom with padding', '#p{height:5px;overflow:auto;padding:1px 2px;border:1px solid}#a{position:sticky;bottom:1px;height:1px}i{display:block;height:3px}', '<div id=p><i id=b></i><i id=c></i><i id=d></i><div id=a></div></div>'),
	st('at the top with padding', '#p{height:5px;overflow:auto;padding:2px;border:1px solid}#a{position:sticky;top:1px;height:1px}i{display:block;height:3px}', '<div id=p><div id=a></div><i id=c></i><i id=d></i></div>'),
	st('at the bottom of the screen', '#a{position:sticky;bottom:0;height:1px}#b{height:60px}', '<div id=b></div><div id=a></div>'),
	st('between both insets', '#p{height:5px;overflow:auto}#a{position:sticky;top:0;bottom:0;height:7px}i{display:block;height:3px}', '<div id=p><i id=b></i><div id=a></div></div>'),
	st('left and right', '#p{width:20px;overflow:auto;display:flex}#a,#b{position:sticky;left:0;right:0;flex:0 0 5px}#a{left:2px}i{flex:0 0 12px}', '<div id=p><div id=a></div><i id=c></i><i id=d></i><div id=b></div></div>'),
	st('percentages', '#p{height:10px;overflow:auto}#a{position:sticky;top:20%;height:2px}#b{height:14px}', '<div id=p><div id=a></div><div id=b></div></div>'),
	st('in another sticky box', '#p{height:10px;overflow:auto}#a{position:sticky;top:2px;height:5px}#b{position:sticky;top:4px;height:1px}#c{height:14px}', '<div id=p><div id=a><div id=b></div></div><div id=c></div></div>'),
	st('with an absolute child', '#p{height:10px;overflow:auto}#a{position:sticky;top:2px;height:5px}#b{position:absolute;right:0;bottom:0;width:2px;height:1px}#c{height:14px}', '<div id=p><div id=a><div id=b></div></div><div id=c></div></div>'),
	st('with a fixed child', '#p{height:10px;overflow:auto}#a{position:sticky;top:2px;height:5px}#b{position:fixed;right:0;bottom:0;width:2px;height:1px}#c{height:14px}', '<div id=p><div id=a><div id=b></div></div><div id=c></div></div>'),
	st('in a clipped box', '#p{height:10px;overflow:auto}#q{overflow:clip}#a{position:sticky;top:2px;height:1px}#c{height:14px}', '<div id=p><div id=q><div id=a></div><div id=c></div></div></div>'),
	st('table header', '#p{height:4px;overflow:auto}table{border-spacing:0}td,th{padding:0}th{position:sticky;top:1px}', '<div id=p><table id=t><tr><th id=a>h</th></tr><tr><td id=b>x</td></tr><tr><td id=c>x</td></tr></table></div>'),
	st('table footer', '#p{height:3px;overflow:auto}table{border-spacing:0}td{padding:0}tfoot{position:sticky;bottom:0}', '<div id=p><table id=t><tbody><tr><td id=b>x</td></tr><tr><td id=c>x</td></tr><tr><td id=d>x</td></tr><tr><td id=e>x</td></tr></tbody><tfoot id=a><tr><td id=f>f</td></tr></tfoot></table></div>'),
	st('grid sidebar', '#p{height:8px;overflow:auto;display:grid;grid-template-columns:10px 20px}#a{position:sticky;top:2px;align-self:start;height:2px}#b{height:20px}', '<div id=p><div id=a></div><div id=b></div></div>'),
	st('grid row holds it', '#p{height:8px;overflow:auto;display:grid;grid-template-rows:3px 20px}#a{position:sticky;top:2px;align-self:start;height:2px}', '<div id=p><div id=a></div><div id=b></div></div>'),
	st('flex sidebar', '#p{height:8px;overflow:auto}#q{display:flex}#a{position:sticky;bottom:1px;align-self:flex-end;height:2px;width:5px}#b{height:20px;flex:1}', '<div id=p><div id=q><div id=a></div><div id=b></div></div></div>'),
	st('translated', '#p{height:10px;overflow:auto}#a{position:sticky;top:3px;height:2px;transform:translate(2px,1px)}#b{height:14px}', '<div id=p><div id=a></div><div id=b></div></div>'),
	st('inline-block', '#p{height:10px;overflow:auto}#a{position:sticky;top:2px;display:inline-block;height:1px;width:4px}#b{height:14px}', '<div id=p>ab<span id=a></span><div id=b></div></div>'),
];

// Sticky boxes in one another, and in a scroll container that a reversed flex direction fills from its end.
export const gaps = new Set<string>(['#1.16', '#1.68', '#1.232', '#1.264']);

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 15485863;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: () => string) => (r(100) < p ? v() : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const box = (depth: number): string => {
			const me = id++;
			let css = some(35, () => pick('', 'flex-direction:row-reverse;', 'flex-direction:column;', 'flex-direction:column-reverse;', 'flex-wrap:wrap;', 'flex-wrap:wrap-reverse;') + 'display:flex;');
			css += some(35, () => `justify-content:${pick(...justify)};`) + some(35, () => `align-items:${pick(...align)};`) + some(15, () => `align-self:${pick(...align)};`);
			css += some(30, () => `padding:${r(3)}px ${r(3)}px;`) + some(15, () => `margin:${r(3)}px ${r(3)}px;`);
			css += some(45, () => `height:${r(14)}px;`) + some(35, () => `width:${4 + r(30)}px;`) + some(20, () => 'overflow:auto;');
			const kind = r(100);
			if (kind < 25) css += `position:sticky;${pick('top', 'bottom', 'top', 'left', 'right')}:${r(5)}px;` + some(20, () => `${pick('top', 'bottom')}:${r(5)}px;`);
			else if (kind < 45) css += 'position:absolute;' + some(20, () => `${pick('top', 'bottom', 'left', 'right')}:${r(5)}px;`);
			else if (kind < 52) css += 'position:relative;';
			const kids = depth < 4 ? Array.from({ length: r(4) }, () => box(depth + 1)).join('') : '';
			return `<div id=n${me} style="${css}">${kids || some(60, () => pick('ab', 'abc'))}</div>`;
		};
		return ['generated', `#${seed}.${k}`, '', `<div id=root style="width:${20 + r(40)}px">${box(0)}${box(0)}${box(1)}</div>`];
	});
}
