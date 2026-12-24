// Multi-column layout.
import type { Case } from './case.ts';

const lines = (n: number, p = 'x') => Array.from({ length: n }, (_, i) => p + i).join('\n');
const box = (id: string, h: number) => `<i id=${id} style="display:inline-block;width:2px;height:${h}px"></i>`;
const two = '#p{width:21px;columns:2}';
const fill = `${two}#p{height:4px;column-fill:auto}`;
const zz = '<div id=z>zz</div>';
export const gaps = new Set([
	'break-inside: avoid, taller than a column',
	'break-inside: avoid, forced break inside',
	'break-after, then the padding of its parent',
	'widows that no column has room for',
	'forced break in a minimum height',
	'a margin after it, with no room left',
	'flex container taller than a column',
	'overflow: clip',
	'nested columns taller than a column',
	'absolute box against a split box',
	// Floats don't split, and their height doesn't count toward their column's.
	'taller than the text',
	'taller than a column',
	'before a spanner',
]);
const float = '#f{float:left;width:3px;height:2px}';
const hand: Case[] = [
	['size', 'aspect-ratio sizes the columns', '#p{columns:2;column-gap:0;aspect-ratio:10/1}#a{height:4px}#b{height:4px}', '<div id=p><div id=a></div><div id=b></div></div>'],
	['size', 'align-content of a multi-column box with a split child', '#p{columns:2;column-gap:0;column-rule:1px solid;height:9px;align-content:center;column-fill:balance}', '<div id=p><div id=a>a\nb\nc</div><div id=b>d</div></div>'],
	['break', 'balancing a box its lines overflow', '#p{columns:2;column-gap:0;height:9px;column-fill:balance}#a{height:4px}', '<div id=p><div id=a>a\nb\nc</div><div id=b>d</div></div>'],
	['size', 'align-content of a multi-column box around a spanner', '#p{columns:2;column-gap:0;height:12px;align-content:end}#a,#c{height:4px}#b{column-span:all;height:1px}', '<div id=p><div id=a></div><div id=b></div><div id=c></div></div>'],
	['size', 'align-content of a multi-column box', '#p{columns:2;column-gap:0;height:9px;align-content:end}#a{height:4px}', '<div id=p><div id=a></div></div>'],
	['float', 'at the start', `${two}${float}`, `<div id=p><div id=f></div><div id=a>${lines(7)}</div></div>`],
	['float', 'in the second column', `${fill}${float}`, `<div id=p><div id=a>${lines(5)}</div><div id=f></div><div id=b>${lines(3)}</div></div>`],
	['float', 'on the right', `${two}${float}#f{float:right}`, `<div id=p><div id=a>${lines(3)}</div><div id=f></div><div id=b>${lines(5)}</div></div>`],
	['float', 'in the middle of a line', `${two}${float}`, `<div id=p><div id=a>x0\nx1 <span id=f></span>x2\nx3\nx4\nx5</div></div>`],
	['float', 'taller than the text', `${two}${float}#f{height:4px}`, '<div id=p><div id=f></div><div id=a>x</div></div>'],
	['float', 'taller than a column', `${fill}${float}#f{height:6px}`, `<div id=p><div id=f></div><div id=a>${lines(6)}</div></div>`],
	['float', 'before the columns', `${two}${float}`, `<div id=f></div><div id=p><div id=a>${lines(6)}</div></div>`],
	['float', 'columns that float', `${two}#p{float:left}`, `<div id=p><div id=a>${lines(6)}</div></div><div id=b>y</div>`],
	['float', 'before a spanner', `${two}${float}#s{column-span:all}`, `<div id=p><div id=a>${lines(2)}</div><div id=f></div><div id=s>s</div><div id=b>${lines(4)}</div></div>`],
	['float', 'max-content', `#p{width:max-content;columns:2}${float}`, '<div id=p><div id=f></div><div id=a>abc def</div></div>'],
	['columns', 'count', '#p{column-count:3}', `<div id=p><div id=a>${lines(9)}</div></div>`],
	['columns', 'width', '#p{column-width:14px}', `<div id=p><div id=a>${lines(9)}</div></div>`],
	['columns', 'width wider than the box', '#p{width:20px;column-width:30px}', `<div id=p><div id=a>${lines(3)}</div></div>`],
	['columns', 'count and width', '#p{columns:3 10px}', `<div id=p><div id=a>${lines(9)}</div></div>`],
	['columns', 'width over count', '#p{width:30px;columns:5 10px}', `<div id=p><div id=a>${lines(9)}</div></div>`],
	['columns', 'column-gap', '#p{columns:2;column-gap:10%}', `<div id=p><div id=a>${lines(4)}</div></div>`],
	['columns', 'column-gap: 0', '#p{columns:2;gap:0}', `<div id=p><div id=a>${lines(4)}</div></div>`],
	['columns', 'text straight inside', two, `<div id=p>${lines(5)}<span id=s>s</span></div>`],
	['columns', 'empty', two, '<div id=p></div><div id=a>a</div>'],
	['columns', 'padding and border', `${two}#p{padding:1px 2px;border:1px solid}`, `<div id=p><div id=a>${lines(5)}</div></div>`],
	['columns', 'in a flex item', '#f{display:flex}#p{columns:2;flex:1}#q{width:10px}', `<div id=f><div id=q></div><div id=p><div id=a>${lines(5)}</div></div></div>`],
	['columns', 'as a stretched flex item', '#f{display:flex;height:3px}#p{columns:2;flex:1}', `<div id=f><div id=p><div id=a>${lines(9)}</div></div></div>`],
	['columns', 'on an inline-block', '#p{columns:2;display:inline-block}', `a <span id=p><div id=a>${lines(4)}</div></span> b`],
	['columns', 'on a flex container does nothing', '#p{columns:2;display:flex}', '<div id=p><div id=a>hello there</div></div>'],
	['height', 'fixed, balanced', `${two}#p{height:9px}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'fixed, overflowing to the side', `${two}#p{height:3px}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'max-height', `${two}#p{max-height:3px}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'min-height', `${two}#p{min-height:8px}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'zero', `${two}#p{height:0}`, `<div id=p><div id=a>${lines(3)}</div></div>`],
	['height', 'column-fill: auto, fixed', fill, `<div id=p><div id=a>${lines(5)}</div></div>`],
	['height', 'column-fill: auto, automatic', `${two}#p{column-fill:auto}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'column-fill: auto, max-height', `${two}#p{column-fill:auto;max-height:8px}`, `<div id=p><div id=a>${lines(12)}</div></div>`],
	['height', 'column-fill: auto, content under max-height', `${two}#p{column-fill:auto;max-height:8px}`, `<div id=p><div id=a>${lines(3)}</div></div>`],
	['balance', 'three paragraphs', two, `<div id=p><div id=a>${lines(3)}</div><div id=b>${lines(3)}</div><div id=c>${lines(3)}</div></div>`],
	['balance', 'a block splits', two, '<div id=p><div id=a style="height:5px"></div></div>'],
	['balance', 'tallest box', two, `<div id=p><div id=a style="height:1px"></div><div id=b>${box('i', 5)}</div><div id=c>${box('j', 2)}</div></div>`],
	['break', 'orphans', `${two}#p{height:4px;column-fill:auto}#a{height:3px}`, `<div id=p><div id=a></div><div id=b>${lines(4)}</div>${zz}</div>`],
	['break', 'widows', `${two}#p{height:4px;column-fill:auto}#a{height:1px}`, `<div id=p><div id=a></div><div id=b>${lines(4)}</div>${zz}</div>`],
	['break', 'padding around lines', `${fill}#a{padding:3px 1px}`, `<div id=p><div id=a>${lines(4)}</div>${zz}</div>`],
	['break', 'bottom padding and border', `${fill}#a{padding:0 1px 2px;border:1px solid}`, `<div id=p><div id=a>${lines(3)}</div>${zz}</div>`],
	['break', 'only padding', `${fill}#a{padding:3px 1px}`, `<div id=p><div id=a></div>${zz}</div>`],
	['break', 'padding taller than a column', `${fill}#a{padding-top:6px}`, `<div id=p><div id=a>a</div>${zz}</div>`],
	['break', 'bottom padding taller than a column', `${fill}#a{padding-bottom:6px}`, `<div id=p><div id=a>a</div>${zz}</div>`],
	['break', 'padding after blocks', `${fill}#a{padding-bottom:2px}#c{height:1px}#d{height:2px}`, `<div id=p><div id=a><div id=c></div><div id=d></div></div>${zz}</div>`],
	['break', 'padding after one block', `${fill}#a{padding-bottom:2px}#c{height:3px}`, `<div id=p><div id=a><div id=c></div></div>${zz}</div>`],
	['break', 'border of a split block', `${fill}#a{height:3px}#c{height:3px;border:1px solid}`, `<div id=p><div id=a></div><div id=c></div>${zz}</div>`],
	['break', 'margin at a break', `${fill}#a{height:3px;margin-bottom:3px}#b{height:2px}`, `<div id=p><div id=a></div><div id=b></div>${zz}</div>`],
	['break', 'a parent fills the column its child leaves', `${fill}#a{height:3px}`, `<div id=p><div id=w><div id=a></div><div id=b>${box('i', 2)}</div></div>${zz}</div>`],
	['break', 'a parent of fixed height', `${fill}#a{height:3px}#w{height:7px}`, `<div id=p><div id=w><div id=a></div><div id=b>${box('i', 2)}</div></div>${zz}</div>`],
	['break', 'a parent of minimum height', `${fill}#a{height:3px}#w{min-height:7px}`, `<div id=p><div id=w><div id=a></div><div id=b>${box('i', 2)}</div></div>${zz}</div>`],
	['break', 'fixed height with padding', `${fill}#a{height:3px;padding-bottom:2px}`, `<div id=p><div id=a>${lines(3)}</div>${zz}</div>`],
	['break', 'content past a fixed height', `${fill}#a{height:2px}`, `<div id=p><div id=a>${lines(6)}<span id=s>s</span></div>${zz}</div>`],
	['break', 'empty box at the end of a column', `${fill}#a{height:4px}`, `<div id=p><div id=a></div><div id=b></div>${zz}</div>`],
	['break', 'line taller than a column', fill, `<div id=p><div id=a>${box('i', 1)}\n${box('j', 6)}\nx</div>${zz}</div>`],
	['break', 'orphans: 3', `${fill}#a{height:2px}#b{orphans:3}`, `<div id=p><div id=a></div><div id=b>${lines(5)}</div>${zz}</div>`],
	['break', 'widows: 3, inherited', `${fill}#p{widows:3}#a{height:1px}`, `<div id=p><div id=a></div><div id=b>${lines(5)}</div>${zz}</div>`],
	['break', 'orphans and widows: 1', `${two}#p{orphans:1;widows:1}`, `<div id=p><div id=a>${lines(3)}</div><div id=b>${lines(2)}</div></div>`],
	['break', 'break-before: column', `${two}#b{break-before:column}`, `<div id=p><div id=a>${lines(4)}</div><div id=b>b</div></div>`],
	['break', 'break-before: column, with a margin', `${two}#b{break-before:column;margin-top:1px}`, `<div id=p><div id=a>${lines(4)}</div><div id=b>b</div></div>`],
	['break', 'break-after: column', `${two}#a{break-after:column}`, `<div id=p><div id=a>a</div><div id=b>${lines(4)}</div></div>`],
	['break', 'break-before on a first child', `${two}#c{break-before:column}`, `<div id=p><div id=a>a</div><div id=b><div id=c>${lines(4)}</div></div></div>`],
	['break', 'more forced breaks than columns', `${two}.b{break-before:column}`, `<div id=p><div id=a>${lines(2)}</div><div id=b class=b>${lines(3)}</div><div id=c class=b>${lines(2)}</div></div>`],
	['break', 'forced break inside a block', `${two}#w{padding:1px}#b{break-before:column}`, `<div id=p><div id=w><div id=a>a</div><div id=b>${lines(4)}</div></div></div>`],
	['break', 'break-inside: avoid', `${two}#b{break-inside:avoid}`, `<div id=p><div id=a>${lines(2)}</div><div id=b>${lines(4)}</div><div id=c>c</div></div>`],
	['break', 'break-inside: avoid, taller than a column', `${fill}#b{break-inside:avoid}`, `<div id=p><div id=a>a</div><div id=b>${lines(6)}</div><div id=c>c</div></div>`],
	['break', 'break-inside: avoid, forced break inside', `${two}#b{break-inside:avoid}#d{break-before:column}`, `<div id=p><div id=b><div id=c>${lines(3)}</div><div id=d>${lines(2)}</div></div></div>`],
	['break', 'break-before: avoid', `${fill}#b{break-before:avoid}`, `<div id=p><div id=a>${lines(2)}</div><div id=o>${lines(2)}</div><div id=b>b</div></div>`],
	['break', 'widows that no column has room for', '#p{width:53px;columns:3}#b{widows:3}', `<div id=p><div id=a>a</div><div id=b>${lines(4)}</div></div>`],
	['break', 'forced break in a minimum height', `${two}#a{min-height:5px}#c{break-before:column}`, `<div id=p>${lines(6)}<div id=a><div id=b>x</div><div id=c>y</div></div>${zz}</div>`],
	['span', 'a margin after it, with no room left', '#p{width:44px;columns:3;max-height:4px}#s{column-span:all}#b{margin-top:2px;height:1px}', `<div id=p><div id=a>${lines(12)}</div><div id=s>s</div><div id=b></div></div>`],
	['break', 'break-after, then the padding of its parent', `${two}#p{height:4px}#w{padding-bottom:2px}#a{break-after:column}`, `<div id=p><div id=w><div id=a><div id=b>${lines(7)}</div></div></div>${zz}</div>`],
	['break', 'break-after: avoid', `${fill}#a{height:1px}#o{break-after:avoid}`, `<div id=p><div id=a></div><div id=c>${lines(2)}</div><div id=o>o</div><div id=b>${lines(3)}</div></div>`],
	['whole', 'clipped box', `${fill}#a{height:2px}#b{overflow:hidden}`, `<div id=p><div id=a></div><div id=b><div id=c>${lines(4)}</div></div>${zz}</div>`],
	['whole', 'clipped box taller than a column', `${fill}#a{height:2px}#b{overflow:hidden;height:6px}`, `<div id=p><div id=a></div><div id=w><div id=b></div></div>${zz}</div>`],
	['whole', 'inline-block', two, `<div id=p><div id=a>a ${box('i', 3)} b ${box('j', 2)} cccccc ${box('k', 2)}<span id=s>s</span></div></div>`],
	['whole', 'flex row of short items', `${fill}#f{display:flex}`, `<div id=p><div id=o>${lines(4)}</div><div id=f><b id=a>a</b><b id=b>b</b></div>${zz}</div>`],
	['span', 'between paragraphs', `${two}#s{column-span:all}`, `<div id=p><div id=a>${lines(4)}</div><div id=s>s</div><div id=b>${lines(5)}</div></div>`],
	['span', 'first and last', `${two}#s,#t{column-span:all}`, `<div id=p><div id=s>s</div><div id=a>${lines(4)}</div><div id=t>t</div></div>`],
	['span', 'two in a row', `${two}#s,#t{column-span:all}`, `<div id=p>aa<div id=s>s</div><div id=t>t</div><div id=b>${lines(3)}</div></div>`],
	['span', 'margins and width', `${two}#s{column-span:all;margin:1px 2px;width:50%}`, `<div id=p><div id=a>${lines(4)}</div><div id=s>s</div><div id=b>${lines(4)}</div></div>`],
	['span', 'in a fixed height', `${two}#p{height:7px}#s{column-span:all}`, `<div id=p><div id=a>${lines(4)}</div><div id=s>s</div><div id=b>${lines(12)}</div></div>`],
	['span', 'column-fill: auto', `${two}#p{height:7px;column-fill:auto}#s{column-span:all}`, `<div id=p><div id=a>${lines(4)}</div><div id=s>s</div><div id=b>${lines(6)}</div></div>`],
	['span', 'inside a block', `${two}#w{padding:1px;border:1px solid}#s{column-span:all}`, `<div id=p><div id=w><div id=a>${lines(4)}</div><div id=s>s</div><div id=b>${lines(4)}</div></div>${zz}</div>`],
	['span', 'first inside a block', `${two}#w{padding:1px}#s{column-span:all}`, `<div id=p><div id=w><div id=s>s</div><div id=b>${lines(2)}</div></div>${zz}</div>`],
	['span', 'inside a block of fixed height', `${two}#w{height:9px}#s{column-span:all}`, `<div id=p><div id=w><div id=a>${lines(2)}</div><div id=s>s</div><div id=b>b</div></div>${zz}</div>`],
	['span', 'not in an inline-block', `${two}#s{column-span:all}`, '<div id=p><div id=b style="display:inline-block"><div id=s>s</div>x</div></div>'],
	['span', 'holds another multi-column box', `${two}#s{column-span:all;columns:3}`, `<div id=p><div id=a>${lines(4)}</div><div id=s><div id=b>${lines(6)}</div></div><div id=c>${lines(4)}</div></div>`],
	['whole', 'flex container taller than a column', `${fill}#w{display:flex;flex-direction:column}#a,#b{height:3px}`, `<div id=p><div id=w><div id=a></div><div id=b></div></div>${zz}</div>`],
	['whole', 'clipped box taller than a column', `${fill}#w{overflow:hidden}#a,#b{height:3px}`, `<div id=p><div id=w><div id=a></div><div id=b></div></div>${zz}</div>`],
	['whole', 'overflow: clip', `${fill}#w{overflow:clip}#a,#b{height:3px}`, `<div id=p><div id=w><div id=a></div><div id=b></div></div>${zz}</div>`],
	['whole', 'nested columns taller than a column', `${fill}#w{columns:2}`, `<div id=p><div id=w>${lines(14)}</div>${zz}</div>`],
	['whole', 'absolute box against a split box', `${fill}#w{position:relative;height:7px}#a{position:absolute;bottom:0;left:0;width:2px;height:1px}`, `<div id=p><div id=w><div id=a></div></div>${zz}</div>`],
	['whole', 'absolute box at its static position', `${fill}#a{position:absolute;width:2px;height:1px}`, `<div id=p><div id=b>${lines(6)}</div><div id=a></div></div>`],
	['whole', 'relative box in a column', `${two}#a{position:relative;left:1px;top:1px}`, `<div id=p><div id=a>${lines(4)}</div>${zz}</div>`],
	['nested', 'multi-column box in a column', `${two}#q{columns:2}`, `<div id=p><div id=q><div id=a>${lines(4)}</div></div><div id=b>${lines(2)}</div></div>`],
	['position', 'relative', `${fill}#a{position:relative;top:1px;left:1px}`, `<div id=p><div id=a>${lines(6)}</div>${zz}</div>`],
	['position', 'absolute, static position', `${fill}#s{position:absolute;width:1px;height:1px}`, `<div id=p><div id=a><div id=b>${lines(6)}</div><div id=s></div></div></div>`],
	['position', 'absolute in the container', `${fill}#p{position:relative}#s{position:absolute;right:0;bottom:0}`, `<div id=p><div id=a>${lines(6)}<div id=s>s</div></div></div>`],
	...['max-content', 'min-content', 'fit-content'].flatMap((v): Case[] => ['2', '4px', '9px', '3 4px', '3 14px'].map((c) => ['width', `${v}, columns: ${c}`, `#p{columns:${c};width:${v}}`, '<div id=p><div id=a>hello there</div></div>'])),
	['width', 'max-content with a spanning box', '#p{columns:2;width:max-content}#s{column-span:all}', '<div id=p><div id=a>hi</div><div id=s>much longer</div></div>'],
];
export const cases = hand.map(([group, name, css, html]): Case => [group, name, `div{white-space:pre-line}${css}`, html]);

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: string) => (r(100) < p ? v : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const words = (n: number) => Array.from({ length: 1 + r(n) }, () => 'abcdefgh'.slice(0, 1 + r(8))).join(' ');
		const atom = () => `<i id=n${id++} style="display:inline-block;width:${1 + r(4)}px;height:${1 + r(3)}px"></i>`;
		const columns = pick('2', '3', '4', 'auto 9px', '3 8px', '2');
		const height = pick('', '', '', `height:${3 + r(8)}px;`, `max-height:${3 + r(8)}px;`);
		const breaks = (last: boolean) => {
			const widows = 1 + r(3);
			const lines = some(7, `orphans:${widows + r(3)};widows:${widows};`);
			return `${some(5, `break-${last ? 'before' : pick('before', 'after')}:column;`)}${lines}`;
		};
		let spanned = false;
		const item = (depth: number, first: boolean, last: boolean): string => {
			const n = `id=n${id++}`;
			const margin = `${breaks(last)}${first || spanned ? '' : some(20, `margin-top:${1 + r(2)}px;`)}`;
			const pad = some(25, `padding:${r(3)}px ${r(2)}px;`);
			const border = some(15, 'border:1px solid;');
			const edge = pad + border;
			const kind = r(12);
			spanned = kind === 9 && !first && !last || spanned && height !== '';
			if (kind < 5 || depth > 2) return `<div ${n} style="${margin}${edge}${height ? '' : some(12, 'break-inside:avoid;')}">${words(24)}${some(20, ` ${atom()} ${words(8)}`)}</div>`;
			if (kind < 7) return `<div ${n} style="${margin}${edge}height:${1 + r(7)}px"></div>`;
			if (kind === 7) return `<div ${n} style="${margin}overflow:hidden">${words(6)}</div>`;
			if (kind === 8) return `<div ${n} style="${margin}display:flex"><b id=n${id++} style="">a</b><b id=n${id++} style="flex:1">b</b></div>`;
			if (kind === 9 && !first && !last) return `<div ${n} style="column-span:all;${edge}">${words(8)}</div>`;
			const c = 1 + r(3);
			const least = some(15, `min-height:${2 + r(6)}px;`);
			const kids = Array.from({ length: c }, (_, i) => item(depth + 1, i === 0, i === c - 1)).join('');
			return `<div ${n} style="${margin}${border}${kids.includes(':column;') ? '' : pad + least}">${kids}</div>`;
		};
		const c = 2 + r(5);
		const style = `width:${30 + r(25)}px;columns:${columns};${some(40, `column-gap:${r(4)}px;`)}${height}${some(20, 'column-fill:auto;')}${some(20, 'padding:1px;')}`;
		const page = `<div id=root style="${style}">${Array.from({ length: c }, (_, i) => item(0, i === 0, i === c - 1)).join('')}</div>`;
		return ['generated', `#${seed}.${k}`, '', some(20, 'x') ? `<div id=f style="display:flex"><b id=g style="width:5px">g</b>${page}</div>` : page];
	});
}
