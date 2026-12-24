// Margins that collapse, and what places a block across its container.
import type { Case } from './case.ts';

const m = (name: string, css: string, html: string): Case => ['collapse', name, css, html];
const across = (name: string, css: string, html = '<div id=p><div id=a>ab</div></div>'): Case => ['across', name, css, html];

export const cases: Case[] = [
	m('siblings: the larger', '#a,#b,#c{height:2px}#a{margin:3px 0}#b{margin:1px 0 5px}#c{margin:2px 0}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('siblings: a negative one adds', '#a,#b{height:4px}#a{margin-bottom:3px}#b{margin-top:-2px}', '<div id=a></div><div id=b></div>'),
	m('siblings: the most negative', '#a,#b{height:6px}#a{margin-bottom:-1px}#b{margin-top:-4px}', '<div id=a></div><div id=b></div>'),
	m('first child, and its first child', '#p{margin-top:1px}#a{margin-top:4px}#b{margin-top:2px;height:1px}', '<div id=p><div id=a><div id=b></div></div></div><div id=c>x</div>'),
	m('last child, and its last child', '#p{margin-bottom:1px}#a{margin-bottom:4px}#b{margin-bottom:2px;height:1px}', '<div id=p><div id=a><div id=b></div></div></div><div id=c>x</div>'),
	m('padding keeps a child in', '#p{padding:1px 0}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('border at the top alone', '#p{border-top:1px solid}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('text before a child', '#a{margin:2px 0}', '<div id=p>ab<div id=a>cd</div></div><div id=c>x</div>'),
	m('text after a child', '#a{margin:2px 0}', '<div id=p><div id=a>cd</div>ab</div><div id=c>x</div>'),
	m('a height drops the last margin', '#p{height:5px}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('a minimum height drops it too', '#p{min-height:5px}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('a minimum height that changes nothing', '#p{min-height:1px}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('through an empty block', '#a,#c{height:1px}#b{margin:2px 0 4px}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('through empty blocks in one another', '#a,#c{height:1px}#b{margin:1px 0}#d{margin:3px 0 2px}#e{margin:-1px 0}', '<div id=a></div><div id=b><div id=d></div><div id=e></div></div><div id=c></div>'),
	m('an empty block first', '#b{margin:2px 0 4px}#c{height:1px;margin-top:1px}', '<div id=p><div id=b></div><div id=c></div></div>'),
	m('an empty block last', '#b{margin:2px 0 4px}#c{height:1px;margin-bottom:1px}', '<div id=p><div id=c></div><div id=b></div></div><div id=d>x</div>'),
	m('an empty block with a border', '#a,#c{height:1px}#b{margin:2px 0;border-top:1px solid}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('an empty scroll container', '#a,#c{height:1px}#b{margin:2px 0;overflow:hidden}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('an empty flex container', '#a,#c{height:1px}#b{margin:2px 0;display:flex}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('flex items keep theirs', '#p{display:flex}#a{margin:2px 0}#b{margin:3px 0;height:1px}', '<div id=p><div id=a><div id=b></div></div></div><div id=c>x</div>'),
	m('a flex container between blocks', '#a,#b,#c{height:1px;margin:2px 0}#b{display:flex}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('flow-root keeps its children in', '#p{display:flow-root;margin:1px 0}#a{margin:2px 0;height:1px}', '<div id=p><div id=a></div></div><div id=c>x</div>'),
	m('a cell keeps its children in', 'table{border-spacing:0}td{padding:0}#a{margin:2px 0;height:1px}', '<table id=t><tr><td id=p><div id=a></div></table><div id=c>x</div>'),
	m('a table between blocks', 'table{border-spacing:0;margin:2px 0}td{padding:0}#a,#c{margin:3px 0;height:1px}', '<div id=a></div><table id=t><tr><td id=b>x</table><div id=c></div>'),
	m('an absolute child after a margin', '#a{height:1px;margin-bottom:3px}#b{position:absolute;width:2px;height:1px}#c{height:1px;margin-top:5px}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('an absolute child first', '#b{position:absolute;width:2px;height:1px}#c{height:1px;margin-top:5px}', '<div id=p><div id=b></div><div id=c></div></div>'),
	m('a float after a margin', '#a{height:1px;margin-bottom:3px}#b{float:left;width:2px;height:1px}#c{height:1px;margin-top:5px}', '<div id=a></div><div id=b></div><div id=c></div>'),
	m('a float first', '#b{float:left;width:2px;height:1px}#c{height:1px;margin-top:5px}', '<div id=p><div id=b></div><div id=c></div></div>'),
	m('clearing a float', '#b{float:left;width:2px;height:4px}#c{clear:both;height:1px;margin-top:2px}', '<div id=p><div id=b></div><div id=c></div></div><div id=d>x</div>'),
	m('clearing a float it is already past', '#a{height:1px}#b{float:left;width:2px;height:2px}#c{clear:both;height:1px;margin-top:5px}', '<div id=p><div id=a></div><div id=b></div><div id=c></div></div><div id=d>x</div>'),
	m('relative offsets come after', '#a,#b{height:2px;margin:2px 0}#a{position:relative;top:1px}', '<div id=a></div><div id=b></div>'),
	m('percentages', '#p{width:40px}#a,#b{height:1px;margin:10% 0}#b{margin-top:5%}', '<div id=p><div id=a></div><div id=b></div></div>'),
	m('paragraphs and a heading', 'h1,p,ul{margin:1em 0;font-size:1px}ul{padding-left:4px}li{display:block}', '<h1 id=a>Title</h1><p id=b>one</p><p id=c>two</p><ul id=d><li id=e>x</li><li id=f><p id=g>y</p></li></ul><p id=h>three</p>'),
	m('in columns', '#p{columns:2;column-gap:0;column-fill:auto;height:6px}#a,#b,#c{height:2px;margin:1px 0}', '<div id=p><div id=a></div><div id=b></div><div id=c></div></div>'),
	m('after a forced break', '#p{columns:2;column-gap:0;column-fill:auto;height:8px}#a,#b{height:2px;margin:1px 0}#b{break-before:column}#c{margin-top:2px;height:1px}', '<div id=p><div id=a></div><div id=b><div id=c></div></div></div>'),
	m('around a spanner', '#p{columns:2;column-gap:0}#a,#c{height:2px;margin:1px 0}#b{column-span:all;height:1px;margin:2px 0}', '<div id=p><div id=a></div><div id=b></div><div id=c></div></div>'),
	across('margin: auto', '#a{width:20px;margin:0 auto}'),
	across('margin: auto, wider than its container', '#p{width:10px}#a{width:20px;margin:0 auto}'),
	across('margin: auto beside a length', '#a{width:20px;margin:0 10px 0 auto}'),
	across('margin: auto of a table', 'table{border-spacing:0;margin:0 auto}td{padding:0}', '<div id=p><table id=t><tr><td id=a>abc</table></div>'),
	across('margin: auto of a flex container', '#a{display:flex;width:20px;margin-left:auto}'),
	across('margin: auto with max-width', '#a{max-width:30px;margin:0 auto}'),
	across('margin: auto with fit-content', '#a{width:fit-content;margin:0 auto}'),
	across('margin: auto of an aligned grid', '#a{display:grid;width:21px;margin:auto}', '<div id=p><div id=a><div id=b>x</div></div></div>'),
	across('margin: auto beside a float', '#f{float:left;width:20px;height:2px}#a{overflow:hidden;width:20px;margin:0 auto}', '<div id=p><div id=f></div><div id=a>ab</div></div>'),
	across('justify-self: center', '#a{justify-self:center}'),
	across('justify-self: end', '#a{width:10px;justify-self:end}'),
	across('justify-self: start', '#a{justify-self:start}'),
	across('justify-self: stretch', '#a{justify-self:stretch}'),
	across('justify-self with a margin', '#a{width:10px;margin-right:5px;justify-self:end}'),
	across('justify-self: center, too wide', '#p{width:10px}#a{width:20px;justify-self:center}'),
	across('justify-self: safe center, too wide', '#p{width:10px}#a{width:20px;justify-self:safe center}'),
	across('justify-self and margin: auto', '#a{width:10px;margin-left:auto;justify-self:center}'),
	across('justify-items on the container', '#p{justify-items:center}#a{width:10px}'),
	across('justify-self of a table', 'table{border-spacing:0;justify-self:end}td{padding:0}', '<div id=p><table id=t><tr><td id=a>abc</table></div>'),
];

export const gaps = new Set<string>();

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 15485863;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: () => string) => (r(100) < p ? v() : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const box = (depth: number): string => {
			const me = id++;
			const kind = r(100);
			let css = some(70, () => `margin:${r(9) - 2}px ${pick('0', '0', '1px', 'auto')} ${r(9) - 2}px;`);
			css += some(12, () => `padding:${pick('1px 0', '1px 0 0', '0 0 1px')};`) + some(10, () => `border-${pick('top', 'bottom')}:1px solid;`);
			css += some(12, () => `height:${r(6)}px;`) + some(8, () => `min-height:${r(5)}px;`) + some(6, () => `max-height:${r(6)}px;`);
			css += some(15, () => `width:${pick(`${5 + r(40)}px`, '50%', 'fit-content')};`);
			css += some(8, () => pick('overflow:hidden;', 'display:flow-root;', 'display:flex;', 'position:relative;top:1px;'));
			if (kind < 6) css += `position:absolute;width:${1 + r(9)}px;height:1px;`;
			if (kind < 3) css = css.replace('position:absolute', 'position:static;float:left');
			const kids = depth < 4 ? Array.from({ length: r(4) }, () => box(depth + 1)).join('') : '';
			const text = some(35, () => pick('ab', 'abc abcd', ' '));
			return `<div id=n${me} style="${css}">${r(2) ? text + kids : kids + text}</div>`;
		};
		return ['generated', `#${seed}.${k}`, '', `<div id=root style="width:${20 + r(40)}px">${box(0)}${box(0)}${box(1)}</div><div id=end>x</div>`];
	});
}
