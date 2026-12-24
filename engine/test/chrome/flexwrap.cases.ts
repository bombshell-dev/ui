// flex-wrap, align-content, order, baseline alignment and aspect-ratio.
import type { Case } from './case.ts';

const b = (n: number) => Array.from({ length: n }, (_, i) => `<div id=${'abcdefgh'[i]}></div>`).join('');
const P = (n: number) => `<div id=p>${b(n)}</div>`;
const W3 = '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:8px;height:2px}';
const C3 = '#p{display:flex;flex-direction:column;flex-wrap:wrap;width:20px;height:5px}#a,#b,#c{width:3px;height:2px}';
const TXT = '<div id=p><div id=a>one</div><div id=b>two words here</div><div id=c>x</div></div>';
const AC = ['normal', 'stretch', 'center', 'start', 'end', 'flex-start', 'flex-end', 'space-between', 'space-around', 'space-evenly'];
const AL = ['stretch', 'flex-start', 'flex-end', 'center', 'start', 'end', 'baseline', 'last baseline'];

// Where the engine still differs from Chrome.
export const gaps = new Set([
	'ratio: intrinsic width from the content height',
	'ratio: keyword width shorter than the content',
	'ratio: flex container in a column',
	'ratio: flex item in a wrapping column',
	'ratio: height set by flexing a row',
	'column wrap: intrinsic width when flexing sets the height',
	'column wrap: intrinsic width with items that flex',
	'column wrap: intrinsic width with baseline items',
	'column wrap: intrinsic width in another wrapping column',
	'column wrap: intrinsic width when a minimum height alone is set',
	'percentage height in a flexed or wrapped line',
	'balance: items of no size',
]);

const F = '#r,#s,#t{display:flex}';
// Items of the given widths, or heights in a column, that neither grow nor shrink.
const sized = (side: 'width' | 'height', ...n: number[]) => `<div id=p>${n.map((v, i) => `<div id=i${i} style="${side}:${v}px;flex:none"></div>`).join('')}</div>`;
const bal = (more: string) => `#p{display:flex;flex-wrap:balance;width:30px;${more}}#p>div{height:2px}`;
const col = (more: string) => `#p{display:flex;flex-direction:column;flex-wrap:balance;${more}}#p>div{width:2px}`;
const big = Array.from({ length: 200 }, (_, i) => 3 + ((i * 7) % 11));
const balance: Case[] = [
	['balance', 'evens out what wrap leaves jagged', bal(''), sized('width', 10, 10, 10, 10)],
	['balance', 'ties put more on the first lines', bal('flex-line-count:3;width:60px'), sized('width', 10, 10, 10, 10, 10)],
	['balance', 'gaps count in the length of a line', bal('width:20px;column-gap:3px'), sized('width', 5, 5, 1, 1, 1, 1, 1)],
	['balance', 'margins count in the length of a line', `${bal('')}#i0{margin-left:10px}`, sized('width', 10, 10, 10, 10, 10)],
	['balance', 'negative margin floored for breaking', `${bal('width:10px')}#i1{margin-left:-12px}`, sized('width', 6, 6, 6)],
	['balance', 'more lines asked than items', bal('flex-line-count:5'), sized('width', 10, 10, 10)],
	['balance', 'asked lines, uneven items', bal('flex-line-count:3;width:60px'), sized('width', 30, 1, 1, 1)],
	['balance', 'fewer asked than wrapping needs', bal('flex-line-count:2;width:12px'), sized('width', 10, 10, 10, 10)],
	['balance', 'an overflowing item', bal('width:10px'), sized('width', 3, 30, 3, 3, 3)],
	['balance', 'an overflowing item with lines asked', bal('width:10px;flex-line-count:4'), sized('width', 3, 30, 3, 3, 3)],
	['balance', 'empty items join the line before', bal('width:10px'), sized('width', 6, 0, 6, 0, 0, 6)],
	['balance', 'empty items first', bal('width:10px'), sized('width', 0, 0, 8, 8)],
	['balance', 'breaks by clamped sizes', `${bal('')}#i0{min-width:20px}#i3{max-width:8px}`, sized('width', 2, 10, 10, 40)],
	['balance', 'then lines flex', `${bal('')}#p>div{flex:1 0 8px !important}`, sized('width', 8, 8, 8, 8, 8)],
	['balance', 'order', `${bal('')}#i0{order:2}`, sized('width', 10, 20, 20, 10)],
	['balance', 'wrap-reverse', bal('flex-wrap:balance wrap-reverse'), sized('width', 10, 10, 10, 10)],
	['balance', 'many items', bal('width:100px'), sized('width', ...big)],
	['balance', 'many items, many lines asked', bal('width:100px;flex-line-count:40'), sized('width', ...big)],
	['balance', 'huge line count', bal('flex-line-count:1000000'), sized('width', 1, 2, 3)],
	['balance', 'lines asked without balance', bal('flex-wrap:wrap;flex-line-count:3'), sized('width', 10, 10, 10, 10)],
	['balance', 'lines asked without wrapping', bal('flex-wrap:nowrap;flex-line-count:3'), sized('width', 10, 10, 10, 10)],
	['balance', 'column without a height', col(''), sized('height', 4, 3, 3, 2, 2, 1, 1)],
	['balance', 'column without a height, lines asked', col('flex-line-count:3'), sized('height', 4, 3, 3, 2, 2, 1, 1)],
	['balance', 'column of a height', col('height:9px'), sized('height', 4, 3, 3, 2, 2, 1, 1)],
	['balance', 'column of a maximum height', col('max-height:9px;row-gap:1px'), sized('height', 4, 3, 3, 2, 2, 1, 1)],
	['balance', 'column reverse', col('flex-direction:column-reverse;flex-wrap:balance wrap-reverse;flex-line-count:2'), sized('height', 4, 3, 3, 2, 2, 1, 1)],
];
for (const [n, width] of [['max-content', 'max-content'], ['min-content', 'min-content'], ['fit-content', 'fit-content']] as const) {
	for (const count of [1, 2, 3]) {
		balance.push(['balance', `row ${n}, ${count} lines`, `#p{display:flex;flex-wrap:balance;width:${width};column-gap:1px;flex-line-count:${count}}`, TXT]);
		balance.push(['balance', `column ${n}, ${count} lines`, `#p{display:flex;flex-direction:column;flex-wrap:balance;width:${width};column-gap:1px;flex-line-count:${count}}`, TXT]);
	}
}
for (const align of ['flex-start', 'stretch']) {
	balance.push(['balance', `column text shares the width, ${align}`, `#p{display:flex;flex-direction:column;flex-wrap:balance;flex-line-count:3;width:32px;column-gap:1px;align-items:${align}}`, TXT]);
}

export const cases: Case[] = [
	['gap', 'ratio: height set by flexing a row', '#r{display:flex;flex-direction:column}#s{display:flex;height:2px;flex:2}#a{aspect-ratio:1/2}', '<div id=r><div id=s><div id=a></div><div id=b>abc</div></div></div>'],
	['gap', 'column wrap: intrinsic width with baseline items', '#r{display:flex}#s{display:flex;flex-direction:column;flex-wrap:wrap;align-items:baseline}#a{width:9px}#b{margin:1px 2px}', '<div id=r><div id=t><div id=s><div id=a></div><div id=b></div></div></div></div>'],
	['balance', 'max-content lines break by the flex basis', '#p{display:flex;flex-wrap:balance;width:max-content;flex-line-count:3}#a,#b,#c,#d{height:1px}#a{width:11px}#b{width:1px}#c{flex:1 1 7px;width:20px}#d{width:1px}', '<div id=p><div id=a></div><div id=b></div><div id=c></div><div id=d></div></div>'],
	['gap', 'column wrap: intrinsic width with items that flex', '#r{display:flex}#s{display:flex;flex-direction:column;flex-wrap:wrap;height:11px;border:1px solid;box-sizing:border-box}#b{display:flex;flex-direction:column;flex:1 1 7px}#c{width:17px;flex:1 2 10px}', '<div id=r><div id=s><div id=a>ab</div><div id=b><div id=c></div></div></div></div>'],
	['flex', 'baseline of a scroll container stays inside it', '#r{display:flex;align-items:last baseline}#s{display:flex}#t{display:flex;flex-direction:column-reverse;height:2px;overflow:hidden}#a{min-height:7px}', '<div id=r><div id=s><div id=t><div id=a>abc</div></div></div><div id=u></div></div>'],
	['gap', 'balance: items of no size', '#p{display:flex;flex-wrap:balance;row-gap:1px;width:0}', '<div id=p><div id=a></div><div id=b></div></div>'],
	...balance,
	['wrap', 'stretched item held by its maximum height', '#p{display:flex;flex-wrap:wrap;width:20px}#b{width:6px;height:6px}#c{height:1px}#a{max-height:3px}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['wrap', 'stretched item with a minimum height above its line', '#p{display:flex;flex-wrap:wrap;width:20px}#b{width:6px;height:6px}#c{height:1px}#a{min-height:9px}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['wrap', 'minimum height stretches the lines and their items', '#p{display:flex;flex-wrap:wrap;width:20px}#b{width:6px;height:6px}#c{height:1px}#p{min-height:12px}#a{display:flex}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['wrap', 'nested wrapping column wider than its content', '#p,#a{display:flex;flex-direction:column;flex-wrap:wrap}#p{align-items:stretch}#b{width:12px;height:1px}', '<div id=p><div id=a><div id=c>ab</div><div id=d>a</div></div><div id=b></div></div>'],
	['automatic minimum', 'row, overflow hidden', '#p{display:flex;width:6px}#a{overflow:hidden}#b{width:4px}', '<div id=p><div id=a>abcdefgh</div><div id=b></div></div>'],
	['automatic minimum', 'column, overflow hidden', '#p{display:flex;flex-direction:column;height:3px}#a{overflow:hidden}#c{height:5px}#b{height:2px;flex:none}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['automatic minimum', 'row, overflow clip', '#p{display:flex;width:6px}#a{overflow:clip}#b{width:4px}', '<div id=p><div id=a>abcdefgh</div><div id=b></div></div>'],
	['automatic minimum', 'column, overflow clip', '#p{display:flex;flex-direction:column;height:3px}#a{overflow:clip}#c{height:5px}#b{height:2px;flex:none}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['automatic minimum', 'row, overflow auto', '#p{display:flex;width:6px}#a{overflow:auto}#b{width:4px}', '<div id=p><div id=a>abcdefgh</div><div id=b></div></div>'],
	['automatic minimum', 'column, overflow auto', '#p{display:flex;flex-direction:column;height:3px}#a{overflow:auto}#c{height:5px}#b{height:2px;flex:none}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['automatic minimum', 'row, overflow scroll', '#p{display:flex;width:6px}#a{overflow:scroll}#b{width:4px}', '<div id=p><div id=a>abcdefgh</div><div id=b></div></div>'],
	['automatic minimum', 'column, overflow scroll', '#p{display:flex;flex-direction:column;height:3px}#a{overflow:scroll}#c{height:5px}#b{height:2px;flex:none}', '<div id=p><div id=a><div id=c></div></div><div id=b></div></div>'],
	['intrinsic', 'fit-content in a flex container sized by its content', '#p{display:flex;width:min-content}#a{width:fit-content}', '<div id=p><div id=a>ab cd ef</div></div>'],
	['intrinsic', 'fit-content in a block sized by its content', '#p{width:min-content}#a{width:fit-content}', '<div id=p><div id=a>ab cd ef</div></div>'],
	['gap', 'ratio: intrinsic width from the content height', `${F}#a{aspect-ratio:3;border:1px solid;box-sizing:border-box}`, '<div id=r><div id=s><div id=t><div id=a></div></div></div></div>'],
	['gap', 'ratio: keyword width shorter than the content', `${F}#a{aspect-ratio:3;width:max-content;height:1px}`, '<div id=r><div id=s><div id=a>ab a abcdef</div></div></div>'],
	['gap', 'ratio: flex container in a column', `${F}#s{flex-direction:column;align-items:flex-end}#t{aspect-ratio:1/2;max-height:7px}#a{width:10px}`, '<div id=r><div id=s><div id=t><div id=a></div></div></div></div>'],
	['gap', 'ratio: flex item in a wrapping column', `${F}#s{flex-direction:column;flex-wrap:wrap-reverse}#a{aspect-ratio:4/1}`, '<div id=r><div id=s><div id=a>ab</div></div></div>'],
	['gap', 'column wrap: intrinsic width when flexing sets the height', '#r{display:flex;flex-direction:column;height:18px}#s{display:flex;flex-direction:column;flex-wrap:wrap;width:max-content;height:1px;flex:2}', '<div id=r><div id=s><div id=a>abcdef</div><div id=b>abcdef</div></div></div>'],
	['gap', 'column wrap: intrinsic width in another wrapping column', `${F}#s,#t{flex-direction:column;flex-wrap:wrap}#s{height:5px}#t{flex-wrap:wrap-reverse;gap:2px 1px;overflow:hidden}#b{padding:1px 0}`, '<div id=r><div id=s><div id=a>ab</div><div id=t><div id=b>abcde</div><div id=c>ab</div></div></div></div>'],
	['gap', 'column wrap: intrinsic width when a minimum height alone is set', `${F}#s{flex-direction:column-reverse;max-height:7px}#t{flex-direction:column;flex-wrap:wrap;width:max-content;min-height:4px}#a{min-height:3px}#b{min-height:5px}`, '<div id=r><div id=s><div id=a></div><div id=t><div id=b>a</div><div id=c>ab</div></div></div></div>'],
	['gap', 'percentage height in a flexed or wrapped line', '#r{display:flex;flex-direction:column}#s{display:flex;height:7px;flex:2}#a{display:flex;height:75%}#b{border:1px solid}', '<div id=r><div id=s><div id=a></div><div id=b></div></div></div>'],
	['wrap', 'row breaks into lines', W3, P(3)],
	['wrap', 'exact fit stays on the line', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:10px;height:1px}', P(3)],
	['wrap', 'gaps', `${W3}#p{gap:1px 3px}#c{width:12px}`, P(3)],
	['wrap', 'row-gap percentage in an auto height', `${W3}#p{row-gap:50%}`, P(3)],
	['wrap', 'row-gap percentage in a definite height', `${W3}#p{row-gap:20%;height:20px}`, P(3)],
	['wrap', 'column row-gap percentage', `${C3}#p{row-gap:20%;height:10px}`, P(3)],
	['wrap', 'wrap-reverse', `${W3}#p{flex-wrap:wrap-reverse}`, P(3)],
	['wrap', 'wrap-reverse with a definite height', `${W3}#p{flex-wrap:wrap-reverse;height:10px;border:1px solid;padding:1px}`, P(3)],
	['wrap', 'flex-flow shorthand', `#p{display:flex;flex-flow:column wrap-reverse;width:20px;height:5px}#a,#b,#c{width:3px;height:2px}`, P(3)],
	['wrap', 'each line grows', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:8px;height:2px;flex-grow:1}', P(3)],
	['wrap', 'an oversized item shrinks alone', '#p{display:flex;flex-wrap:wrap;width:20px}#a{width:30px;height:1px}#b{width:5px;height:1px}', P(2)],
	['wrap', 'max-width breaks by the clamped size', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:18px;max-width:9px;height:1px}', P(3)],
	['wrap', 'min-width breaks by the clamped size', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:2px;min-width:9px;height:1px}', P(3)],
	['wrap', 'zero basis breaks by content', '#p{display:flex;flex-wrap:wrap;width:12px}#a,#b,#c{flex:1 1 0}', TXT],
	['wrap', 'text items', '#p{display:flex;flex-wrap:wrap;width:12px;gap:1px}', TXT],
	['wrap', 'margins', `${W3}#a,#b,#c{margin:1px 2px}`, P(3)],
	['wrap', 'negative margins', `${W3}#a,#b,#c{margin:0 -2px}`, P(3)],
	['wrap', 'percentage widths with a gap', '#p{display:flex;flex-wrap:wrap;width:30px;gap:1px}#a,#b,#c,#d{width:33.333%;height:1px}', P(4)],
	['wrap', 'auto margins work per line', `${W3}#b{margin-left:auto}#c{margin:0 auto}`, P(3)],
	['wrap', 'justify-content per line', `${W3}#p{justify-content:space-between;width:30px}#d,#e{width:8px;height:1px}`, P(5)],
	['wrap', 'row-reverse', `${W3}#p{flex-direction:row-reverse}`, P(3)],
	['wrap', 'row-reverse justify flex-end', `${W3}#p{flex-direction:row-reverse;justify-content:flex-end}`, P(3)],
	['wrap', 'row-reverse wrap-reverse', `${W3}#p{flex-direction:row-reverse;flex-wrap:wrap-reverse}`, P(3)],
	['wrap', 'lines stretch their items', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#c{width:8px;height:3px}#b,#d{width:8px}', P(4)],
	['wrap', 'stretched child of a stretched item', '#p{display:flex;flex-wrap:wrap;width:20px;height:10px}#a,#c{width:12px;height:1px}#b{width:6px;display:flex}#d{width:2px}', '<div id=p><div id=a></div><div id=b><div id=d></div></div><div id=c></div></div>'],
	...AL.map((a): Case => ['wrap', `align-items ${a} per line`, `#p{display:flex;flex-wrap:wrap;width:20px;height:12px;align-items:${a}}#a,#c{width:8px;height:4px}#b,#d{width:8px;height:2px}`, P(4)]),
	...AL.map((a): Case => ['wrap', `wrap-reverse align-items ${a}`, `#p{display:flex;flex-wrap:wrap-reverse;width:20px;height:12px;align-items:${a}}#a,#c{width:8px;height:4px}#b,#d{width:8px;max-height:2px}`, P(4)]),
	['wrap', 'min-height', `${W3}#p{min-height:10px}`, P(3)],
	['wrap', 'max-height', `${W3}#p{max-height:3px}`, P(3)],
	['wrap', 'min-height with stretched items', '#p{display:flex;flex-wrap:wrap;width:20px;min-height:10px}#a,#b,#c{width:8px}', P(3)],
	['wrap', 'nested in a column', '#o{display:flex;flex-direction:column;width:20px;height:12px}#p{display:flex;flex-wrap:wrap}#a,#b,#c{width:8px;height:2px}#d{height:1px}', `<div id=o><div id=p>${b(3)}</div><div id=d></div></div>`],
	['wrap', 'nested in a row', '#o{display:flex;width:30px}#p{display:flex;flex-wrap:wrap;flex:1}#a,#b,#c{width:8px;height:2px}#d{width:12px}', `<div id=o><div id=p>${b(3)}</div><div id=d></div></div>`],
	['column wrap', 'definite height', C3, P(3)],
	['column wrap', 'auto height is one line', `${C3}#p{height:auto}`, P(3)],
	['column wrap', 'max-height breaks lines', `${C3}#p{height:auto;max-height:5px}`, P(3)],
	['column wrap', 'min-height', `${C3}#p{height:auto;min-height:9px}#a{flex-grow:1}`, P(3)],
	['column wrap', 'max-height and growing short line', `${C3}#p{height:auto;max-height:5px}#c{flex-grow:1;height:1px}#d{height:3px;width:2px}`, P(4)],
	['column wrap', 'wrap-reverse', `${C3}#p{flex-wrap:wrap-reverse}`, P(3)],
	['column wrap', 'column-reverse', `${C3}#p{flex-direction:column-reverse}`, P(3)],
	['column wrap', 'stretched widths', `${C3}#a,#c{width:auto}#b{width:6px}`, P(3)],
	['column wrap', 'text widths', '#p{display:flex;flex-direction:column;flex-wrap:wrap;width:20px;height:3px;column-gap:1px;align-content:flex-start}', TXT],
	['column wrap', 'text stretched', '#p{display:flex;flex-direction:column;flex-wrap:wrap;width:20px;height:3px;column-gap:10%}', TXT],
	['column wrap', 'align-items center', '#p{display:flex;flex-direction:column;flex-wrap:wrap;width:21px;height:3px;align-items:center}', '<div id=p><div id=a>one</div><div id=b>two words here!</div><div id=c>x</div></div>'],
	['column wrap', 'wider than the container', '#p{display:flex;flex-direction:column;flex-wrap:wrap;width:6px;height:3px}', TXT],
	['column wrap', 'percentage heights', `${C3}#p{height:10px}#a,#b,#c{height:40%}`, P(3)],
	['intrinsic', 'row max-content', `${W3}#p{width:max-content;column-gap:1px}`, P(3)],
	['intrinsic', 'row min-content', `${W3}#p{width:min-content;column-gap:1px}#b{width:11px}`, P(3)],
	['intrinsic', 'inline-flex wraps', `${W3}#p{display:inline-flex;width:auto}#o{width:19px}`, `<div id=o><div id=p>${b(3)}</div></div>`],
	['intrinsic', 'column wrap max-content', `${C3}#p{width:max-content}#a{width:6px}#c{width:4px}`, P(3)],
	['intrinsic', 'column wrap min-content', `${C3}#p{width:min-content}#a{width:6px}#c{width:4px}`, P(3)],
	['intrinsic', 'column wrap inline-flex', `${C3}#p{display:inline-flex;width:auto}#a{width:6px}#c{width:4px}`, `<div id=o>${P(3)}</div>`],
	['intrinsic', 'column wrap item of a row', `${C3}#o{display:flex;width:30px}#p{width:auto}#a{width:6px}#c{width:4px}#d{width:2px}`, `<div id=o>${P(3)}<div id=d></div></div>`],
	['intrinsic', 'column wrap with auto height', `${C3}#p{width:max-content;height:auto}#a{width:6px}#c{width:4px}`, P(3)],
	['intrinsic', 'column wrap text', '#p{display:inline-flex;flex-direction:column;flex-wrap:wrap;height:2px}', `<div>${TXT}</div>`],
	...AC.map((a): Case => ['align-content', a, `${W3}#p{height:11px;row-gap:1px;align-content:${a}}#b,#c{height:auto}#d{width:8px;height:1px}#e{width:8px}`, P(5)]),
	...AC.map((a): Case => ['align-content', `${a} overflowing`, `${W3}#p{height:4px;align-content:${a}}#d,#e{width:8px;height:2px}`, P(5)]),
	...AC.map((a): Case => ['align-content', `${a} wrap-reverse`, `${W3}#p{flex-wrap:wrap-reverse;height:12px;align-content:${a}}#d,#e{width:8px;height:2px}#b,#c{height:auto}`, P(5)]),
	...AC.map((a): Case => ['align-content', `${a} wrap-reverse overflowing`, `${W3}#p{flex-wrap:wrap-reverse;height:4px;align-content:${a}}#d,#e{width:8px;height:2px}`, P(5)]),
	...AC.map((a): Case => ['align-content', `${a} one line`, `${W3}#p{height:11px;align-content:${a}}#a{height:auto}#b{height:3px}`, P(2)]),
	...AC.map((a): Case => ['align-content', `${a} columns`, `${C3}#p{align-content:${a};width:13px}#b{width:auto}`, P(3)]),
	['align-content', 'ignored without wrap', '#p{display:flex;width:20px;height:8px;align-content:center}#a{width:4px;height:2px}#b{width:4px}', P(2)],
	['align-content', 'place-content shorthand', `${W3}#p{height:12px;place-content:flex-end center}`, P(3)],
	['align-content', 'with min-height', `${W3}#p{min-height:12px;align-content:space-between}`, P(3)],
	['align-content', 'block center', '#p{height:10px;align-content:center}#a{height:2px}', P(1)],
	['align-content', 'block end', '#p{height:10px;padding:1px;align-content:end}#a,#b{height:2px}', P(2)],
	['align-content', 'block overflowing', '#p{height:2px;align-content:center}#a{height:6px}', P(1)],
	['align-content', 'block space-between', '#p{height:10px;align-content:space-between}#a{height:2px}', P(1)],
	['align-content', 'block space-around', '#p{height:10px;align-content:space-around}#a{height:2px}', P(1)],
	['align-content', 'block text and absolute', '#p{position:relative;height:9px;align-content:end}#a{position:absolute;width:1px;height:1px}', '<div id=p><div id=a></div><span id=s>hi</span></div>'],
	['order', 'reorders', '#p{display:flex}#a,#b,#c{width:4px;height:1px}#a{order:2}#b{order:-1}', P(3)],
	['order', 'ties keep document order', '#p{display:flex}#a,#b,#c,#d{width:4px;height:1px}#a,#c{order:1}', P(4)],
	['order', 'column-reverse', '#p{display:flex;flex-direction:column-reverse}#a,#b,#c{height:1px}#b{order:5}', P(3)],
	['order', 'changes the lines', `${W3}#c{order:-1;width:14px}`, P(3)],
	['order', 'ignored in a block', '#a,#b{height:1px}#a{order:2}', P(2)],
	['order', 'text runs are order 0', '#p{display:flex}#a{order:-1}#b{order:1}', '<div id=p><div id=b>bb</div>cc<div id=a>a</div></div>'],
	['baseline', 'different padding', '#p{display:flex;align-items:baseline}#b{padding-top:2px}#c{margin-top:1px;border:1px solid}', '<div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div>'],
	['baseline', 'first baseline keyword', '#p{display:flex;align-items:first baseline}#b{padding-top:2px}', '<div id=p><div id=a>aa bb</div><div id=b>b</div></div>'],
	['baseline', 'last baseline', '#p{display:flex;align-items:last baseline;height:8px}#a{width:2px}#b{padding:1px 0 2px}', '<div id=p><div id=a>aa bb cc</div><div id=b>b</div></div>'],
	['baseline', 'first and last together', '#p{display:flex;width:30px}#a{align-self:baseline;padding-top:1px}#b{align-self:baseline;padding-top:3px}#c,#d{align-self:last baseline;width:2px}#c{margin-bottom:2px}', '<div id=p><div id=a>a</div><div id=b>b</div><div id=c>cc cc cc</div><div id=d>d</div></div>'],
	['baseline', 'no text: bottom edge', '#p{display:flex;align-items:baseline}#a{width:3px;height:4px;margin-bottom:1px}#b{width:3px;height:2px}#c{margin-top:1px}', '<div id=p><div id=a></div><div id=b></div><div id=c>x</div></div>'],
	['baseline', 'line grows to fit', '#p{display:flex;align-items:baseline}#a{padding-top:3px}#b{padding-bottom:4px}#c{width:2px}', '<div id=p><div id=a>a</div><div id=b>b</div><div id=c></div></div>'],
	['baseline', 'nested flex', '#p{display:flex;align-items:baseline}#q{display:flex;flex-direction:column;padding-top:1px}#b{padding-top:2px}', '<div id=p><div id=a>a</div><div id=q><div id=b>b</div><div id=c>c</div></div></div>'],
	['baseline', 'column is start', '#p{display:flex;flex-direction:column;align-items:baseline;width:10px}#b{align-self:last baseline}#c{align-self:first baseline}', '<div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div>'],
	['baseline', 'auto cross margin wins', '#p{display:flex;align-items:baseline;height:6px}#a{margin-top:auto}#b{padding-top:2px}', '<div id=p><div id=a>a</div><div id=b>b</div></div>'],
	['baseline', 'per line', '#p{display:flex;flex-wrap:wrap;align-items:baseline;width:6px}#a,#b,#c,#d{width:3px}#b{padding-top:2px}#c{padding-top:1px}', '<div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div><div id=d>d</div></div>'],
	['baseline', 'wrap-reverse', '#p{display:flex;flex-wrap:wrap-reverse;align-items:baseline;width:20px;height:8px}#a,#b{width:3px}#b{padding:2px 0 1px}', '<div id=p><div id=a>a</div><div id=b>b</div></div>'],
	['baseline', 'wrap-reverse last baseline', '#p{display:flex;flex-wrap:wrap-reverse;align-items:last baseline;width:20px;height:8px}#a,#b{width:3px}#b{padding:2px 0 1px}', '<div id=p><div id=a>a</div><div id=b>b</div></div>'],
	['baseline', 'of the container: its baseline item', '#o{display:flex;align-items:baseline}#p{display:flex}#a{height:5px;width:2px}#b{align-self:baseline;padding-top:2px}', '<div id=o><span id=s>x</span><div id=p><div id=a></div><div id=b>b</div></div></div>'],
	['baseline', 'of the container: order', '#o{display:flex;align-items:baseline}#p{display:flex}#a{padding-top:2px}#b{order:-1;padding-top:1px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div></div></div>'],
	['baseline', 'of the container: first line', '#o{display:flex;align-items:baseline}#p{display:flex;flex-wrap:wrap;width:3px}#a,#b{width:3px}#a{padding-top:2px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div></div></div>'],
	['baseline', 'of the container: wrap-reverse', '#o{display:flex;align-items:baseline}#p{display:flex;flex-wrap:wrap-reverse;width:3px}#a,#b{width:3px}#a{padding-top:2px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div></div></div>'],
	['baseline', 'of the container: last', '#o{display:flex;align-items:last baseline}#p{display:flex;flex-wrap:wrap;width:6px}#a,#b,#c{width:3px}#c{padding-top:2px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div></div>'],
	['baseline', 'inline-flex in text', '#p{display:inline-flex}#a{height:4px;width:2px}#b{align-self:baseline;padding-top:2px}', '<div id=o><span id=s>x</span> <span id=p><div id=a></div><div id=b>b</div></span></div>'],

	['align-content', 'block overflowing end', '#p{height:2px;align-content:end}#a{height:6px}', P(1)],
	['align-content', 'block baseline', '#p{height:10px;align-content:last baseline}#a{height:2px}', P(1)],
	['intrinsic', 'column wrap max-height', '#o{width:max-content}#p{display:flex;flex-direction:column;flex-wrap:wrap;max-height:4px;column-gap:3px}#a{width:6px;height:3px}#b{width:4px;height:3px;margin:0 2px}', `<div id=o>${P(2)}</div>`],
	['intrinsic', 'column wrap text heights', '#o{width:max-content}#p{display:flex;flex-direction:column;flex-wrap:wrap;height:1px}', '<div id=o><div id=p><div id=a>one two three</div><div id=b>x</div></div></div>'],
	['baseline', 'of the container: wrap-reverse last', '#o{display:flex;align-items:last baseline}#p{display:flex;flex-wrap:wrap-reverse;width:3px}#a,#b,#c{width:3px}#a{padding-top:2px}#c{padding:1px 0 3px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div></div>'],
	['baseline', 'of the container: row-reverse', '#o{display:flex;align-items:baseline}#p{display:flex;width:12px;flex-direction:row-reverse}#a,#b,#c{width:3px}#a{padding-top:2px}#c{padding-top:1px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div></div>'],
	['baseline', 'of the container: column-reverse', '#o{display:flex;align-items:baseline}#p{display:flex;width:3px;flex-direction:column-reverse}#a{padding-top:2px}#c{padding-top:1px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div><div id=c>c</div></div></div>'],
	['baseline', 'of the container: prefers an aligned item', '#o{display:flex;align-items:baseline}#p{display:flex;width:12px}#a,#b{width:3px}#b{align-self:last baseline;padding:2px 0 1px}', '<div id=o><span id=s>x</span><div id=p><div id=a>a</div><div id=b>b</div></div></div>'],
	['baseline', 'column wrap-reverse', '#p{display:flex;flex-flow:column wrap-reverse;width:10px;height:2px;align-items:baseline;align-content:flex-start}#a{width:3px;height:1px}#b{width:5px;height:1px;align-self:last baseline}', P(2)],

	['aspect-ratio', 'block, width given', '#a{width:20px;aspect-ratio:4/1}', P(1)],
	['aspect-ratio', 'block, auto width', '#p{width:21px}#a{aspect-ratio:3}', P(1)],
	['aspect-ratio', 'block, height given', '#a{height:4px;aspect-ratio:3/1}', P(1)],
	['aspect-ratio', 'block, both given', '#a{height:4px;width:5px;aspect-ratio:3/1}', P(1)],
	['aspect-ratio', 'block, content taller', '#a{width:4px;aspect-ratio:4/1}', '<div id=p><div id=a>one two three</div></div>'],
	['aspect-ratio', 'block, clipped content taller', '#a{width:4px;aspect-ratio:4/1;overflow:hidden}', '<div id=p><div id=a>one two three</div></div>'],
	['aspect-ratio', 'block, min-height 0', '#a{width:4px;aspect-ratio:4/1;min-height:0}', '<div id=p><div id=a>one two three</div></div>'],
	['aspect-ratio', 'block, content wider', '#a{height:2px;aspect-ratio:1}', '<div id=p><div id=a>unbreakable</div></div>'],
	['aspect-ratio', 'block, min and max height', '#p{width:20px}#a{aspect-ratio:4;max-height:3px}#b{aspect-ratio:10;min-height:4px}', P(2)],
	['aspect-ratio', 'block, min and max width', '#p{width:20px}#a{aspect-ratio:4;max-width:8px}#b{aspect-ratio:4;min-width:28px}', P(2)],
	['aspect-ratio', 'block, height with max-width', '#a{height:4px;aspect-ratio:4;max-width:10px}', P(1)],
	['aspect-ratio', 'block, max-height with width', '#a{width:20px;aspect-ratio:4;max-height:2px}', P(1)],
	['aspect-ratio', 'block, padding, content box', '#a{width:12px;padding:1px 2px;border:1px solid;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'block, padding, border-box', '#a{width:12px;padding:1px 2px;border:1px solid;box-sizing:border-box;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'block, auto and a ratio uses the content box', '#a{width:12px;padding:1px 2px;box-sizing:border-box;aspect-ratio:auto 2/1}', P(1)],
	['aspect-ratio', 'block, degenerate ratio', '#a{width:12px;height:auto;aspect-ratio:0/1}#b{aspect-ratio:1/0;width:3px}#c{aspect-ratio:auto;width:3px}', P(3)],
	['aspect-ratio', 'percentage height of a ratio box', '#a{width:12px;aspect-ratio:2}#b{height:50%}', `<div id=p><div id=a><div id=b></div></div></div>`],
	['aspect-ratio', 'percentage height', '#p{height:10px}#a{height:50%;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'shrink to fit from height', '#a{display:inline-block;height:3px;aspect-ratio:4}', '<div id=p><span id=s>x</span><i id=a></i></div>'],
	['aspect-ratio', 'inline-block width', '#a{display:inline-block;width:8px;aspect-ratio:2}', '<div id=p><span id=s>x</span><i id=a></i></div>'],
	['aspect-ratio', 'inline-block content', '#a{display:inline-block;aspect-ratio:2}', '<div id=p><i id=a>abcd</i></div>'],
	['aspect-ratio', 'inline-flex', '#a{display:inline-flex;height:3px;aspect-ratio:3}#b{width:2px}', '<div id=p><i id=a><b id=b></b></i></div>'],
	['aspect-ratio', 'max-content parent', '#p{width:max-content}#a{height:3px;aspect-ratio:4}', P(1)],
	['aspect-ratio', 'absolute width', '#p{position:relative;width:30px;height:10px}#a{position:absolute;width:12px;aspect-ratio:3}', P(1)],
	['aspect-ratio', 'absolute height', '#p{position:relative;width:30px;height:10px}#a{position:absolute;height:3px;aspect-ratio:3}', P(1)],
	['aspect-ratio', 'absolute left and right', '#p{position:relative;width:30px;height:10px}#a{position:absolute;left:1px;right:5px;aspect-ratio:3}', P(1)],
	['aspect-ratio', 'absolute top and bottom', '#p{position:relative;width:30px;height:10px}#a{position:absolute;top:1px;bottom:1px;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'absolute all insets', '#p{position:relative;width:30px;height:10px}#a{position:absolute;inset:1px;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'absolute content', '#p{position:relative;width:30px;height:10px}#a{position:absolute;aspect-ratio:2}', '<div id=p><div id=a>abcdef</div></div>'],
	['aspect-ratio', 'row item from width', '#p{display:flex;width:30px}#a{width:12px;aspect-ratio:3}#b{width:3px}', P(2)],
	['aspect-ratio', 'row item from width, stretched by a sibling', '#p{display:flex;width:30px}#a{width:12px;aspect-ratio:3}#b{width:3px;height:9px}', P(2)],
	['aspect-ratio', 'row item from height', '#p{display:flex;width:30px}#a{height:3px;aspect-ratio:3}#b{width:3px}', P(2)],
	['aspect-ratio', 'row item stretched in a definite height', '#p{display:flex;width:30px;height:5px}#a{aspect-ratio:2}#b{width:3px}', P(2)],
	['aspect-ratio', 'row item stretched in an auto height', '#p{display:flex;width:30px}#a{aspect-ratio:2}#b{width:3px;height:4px}', P(2)],
	['aspect-ratio', 'row item not stretched', '#p{display:flex;width:30px;height:5px;align-items:flex-start}#a{aspect-ratio:2}#b{width:3px}', '<div id=p><div id=a>abcd</div><div id=b></div></div>'],
	['aspect-ratio', 'row item grows', '#p{display:flex;width:30px;align-items:flex-start}#a{aspect-ratio:2;flex:1}#b{width:10px}', P(2)],
	['aspect-ratio', 'row item shrinks', '#p{display:flex;width:12px;align-items:flex-start}#a{width:20px;aspect-ratio:2}#b{width:4px}', P(2)],
	['aspect-ratio', 'row item automatic minimum', '#p{display:flex;width:10px;align-items:flex-start}#a{height:5px;aspect-ratio:3}#b{width:8px}', P(2)],
	['aspect-ratio', 'row item content minimum', '#p{display:flex;width:10px;align-items:flex-start}#a{width:20px;aspect-ratio:3}#b{width:8px;flex-shrink:0}', '<div id=p><div id=a>abcde</div><div id=b></div></div>'],
	['aspect-ratio', 'row item max-height transfers', '#p{display:flex;width:30px;align-items:flex-start}#a{aspect-ratio:3;max-height:2px}', '<div id=p><div id=a>one two three four five</div></div>'],
	['aspect-ratio', 'row item flex-basis', '#p{display:flex;width:30px;align-items:flex-start}#a{aspect-ratio:3;flex-basis:9px;height:5px}', P(1)],
	['aspect-ratio', 'column item from width', '#p{display:flex;flex-direction:column;width:30px}#a{width:12px;aspect-ratio:3}#b{height:1px}', P(2)],
	['aspect-ratio', 'column item stretched', '#p{display:flex;flex-direction:column;width:12px}#a{aspect-ratio:3}#b{height:1px}', P(2)],
	['aspect-ratio', 'column item from height', '#p{display:flex;flex-direction:column;width:30px}#a{height:4px;aspect-ratio:3}', P(1)],
	['aspect-ratio', 'column item from height, flex-start', '#p{display:flex;flex-direction:column;width:30px;align-items:flex-start}#a{height:4px;aspect-ratio:3}', P(1)],
	['aspect-ratio', 'column item flex-start text', '#p{display:flex;flex-direction:column;width:30px;align-items:flex-start}#a{aspect-ratio:2}', '<div id=p><div id=a>abcdef</div></div>'],
	['aspect-ratio', 'column item grows', '#p{display:flex;flex-direction:column;width:12px;height:12px}#a{aspect-ratio:3;flex:1}#b{height:2px}', P(2)],
	['aspect-ratio', 'column item shrinks', '#p{display:flex;flex-direction:column;width:12px;height:3px}#a{aspect-ratio:2}#b{height:2px}', P(2)],
	['aspect-ratio', 'column item content minimum', '#p{display:flex;flex-direction:column;width:12px;height:2px}#a{aspect-ratio:2}', '<div id=p><div id=a>one two three four five six</div></div>'],
	['aspect-ratio', 'column item center', '#p{display:flex;flex-direction:column;width:20px;align-items:center}#a{height:4px;aspect-ratio:2}', P(1)],
	['aspect-ratio', 'flex container', '#p{display:flex;width:12px;aspect-ratio:3}#a{width:3px}', P(1)],
	['aspect-ratio', 'column flex container', '#p{display:flex;flex-direction:column;width:12px;aspect-ratio:2}#a{flex:1}', P(1)],
	['aspect-ratio', 'flex container, content taller', '#p{display:flex;width:8px;aspect-ratio:4}', '<div id=p><div id=a>one two three four five</div></div>'],
	['aspect-ratio', 'wrapped items', '#p{display:flex;flex-wrap:wrap;width:20px}#a,#b,#c{width:8px;aspect-ratio:2}', P(3)],
];

// Random nested containers, mostly wrapping ones. The gaps above set the limits: ratios only on boxes without flex
// items of their own, in rows and blocks; wrapping columns with a height of their own and not directly inside another
// column, with items that don't flex, nor do a root column's; no percentage heights.
export function generated(count: number, seed = 1): Case[] {
	let s = seed * 104729;
	const rnd = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...xs: T[]): T => xs[rnd(xs.length)]!;
	const maybe = (n: number, f: () => string) => (rnd(n) === 0 ? f() : '');
	const words = () => Array.from({ length: 1 + rnd(4) }, () => 'abcdefgh'.slice(0, 1 + rnd(6))).join(' ');
	const distribute = ['center', 'start', 'end', 'flex-start', 'flex-end', 'space-between', 'space-around', 'space-evenly'];
	const align = ['stretch', 'flex-start', 'flex-end', 'center', 'start', 'end', 'baseline', 'last baseline'];
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const node = (depth: number, parent: '' | 'row' | 'column', stacked = false): string => {
			const kind = depth < 3 && rnd(3) !== 0 ? pick('flex', 'flex', 'flex', 'flex', 'block', 'inline') : 'leaf';
			let css = '';
			let dir: '' | 'row' | 'column' = '';
			let tall = false;
			if (kind === 'flex') {
				const d = pick('row', 'row', 'row', 'column', 'column', 'row-reverse', 'column-reverse');
				dir = d.startsWith('row') ? 'row' : 'column';
				css += `display:flex;flex-direction:${d};`;
				const wraps = dir === 'row' || parent !== 'column';
				if (!wraps || rnd(6) === 0) css += 'flex-wrap:nowrap;';
				else {
					css += `flex-wrap:${pick('wrap', 'wrap', 'wrap-reverse', 'balance', 'wrap balance', 'balance wrap-reverse')};`;
					css += maybe(4, () => `flex-line-count:${rnd(4) + 1};`);
				}
				tall = wraps && dir === 'column';
				css += maybe(2, () => `align-content:${pick('normal', 'stretch', ...distribute)};`);
				css += maybe(4, () => `justify-content:${pick(...distribute)};`);
				css += maybe(2, () => `align-items:${pick(...align)};`);
				css += maybe(3, () => `gap:${rnd(3)}px ${rnd(3)}px;`);
			} else if (kind === 'block') css += maybe(2, () => `align-content:${pick('center', 'end', 'space-evenly', 'start')};`);
			const ratio = kind !== 'flex' && parent !== 'column' && rnd(5) === 0;
			if (ratio) css += `aspect-ratio:${pick('1', '2', '3', '4/1', '1/2', 'auto 2/1')};`;
			// A ratio's box gets one side in px: a width from content and a ratio is a gap.
			if (ratio) css += pick(`width:${rnd(20) + 1}px;`, `height:${rnd(8) + 1}px;`);
			else {
				css += maybe(2, () => `width:${pick(`${rnd(20) + 1}px`, `${rnd(20) + 1}px`, `${(rnd(4) + 1) * 25}%`, 'max-content', 'min-content')};`);
				if (tall) css += `height:${rnd(10) + 2}px;`;
				else css += maybe(3, () => `height:${rnd(8) + 1}px;`);
			}
			css += maybe(7, () => `min-width:${rnd(15)}px;`) + maybe(7, () => `max-width:${rnd(25) + 1}px;`);
			css += maybe(7, () => `min-height:${rnd(8)}px;`) + maybe(7, () => `max-height:${rnd(10) + 1}px;`);
			// Padding gives a ratio's box a height of its own to take a width from: the content height gap.
			const edges = maybe(5, () => `padding:${rnd(2)}px ${rnd(3)}px;`) + maybe(10, () => 'border:1px solid;');
			if (!ratio) css += edges;
			css += maybe(5, () => 'box-sizing:border-box;');
			css += maybe(10, () => 'overflow:hidden;');
			if (parent) {
				const flex = maybe(3, () => `flex:${pick('1', '2', '0 0 auto', '1 1 auto', '.3 1 0px', '1 2 10px', '0 3 auto', 'none', '1 1 7px')};`);
				// What a wrapping column's items flex to isn't known when its width is measured, a gap.
				if (!stacked) css += flex;
				css += maybe(5, () => `margin:${pick('0 1px', '1px 0', '0 0 0 auto', 'auto 0 0 0', '0 auto 0 0', '1px 2px', '0 0 1px', 'auto')};`);
				css += maybe(4, () => `align-self:${pick(...align)};`);
				css += maybe(5, () => `order:${rnd(5) - 2};`);
			}
			// Baseline items widen a wrapping column in a way its measured width misses, a gap.
			const level = (text: string) => text.replace(/align-(items|self):(last )?baseline;/g, '');
			if (tall || stacked) css = level(css);
			const me = `n${id++}`;
			let kids = '';
			// Chrome balances items of no size unlike the draft, a gap: balanced containers' items get a size.
			const some = css.includes('balance') ? 'style="min-width:1px;min-height:1px;' : 'style="';
			if (kind === 'flex') kids = Array.from({ length: rnd(5) + 1 }, () => node(depth + 1, dir, tall).replace('style="', some)).join('');
			else if (kind === 'block') kids = Array.from({ length: rnd(3) }, () => node(depth + 1, '')).join('') || words();
			else if (kind === 'inline') kids = `${words()} <span id=n${id++} style="display:${pick('inline-block', 'inline-flex')};${ratio ? '' : maybe(2, () => `aspect-ratio:${pick('1', '3')};height:${1 + rnd(3)}px;`)}${maybe(3, () => `width:${1 + rnd(8)}px;`)}">${maybe(2, words)}</span> ${maybe(2, words)}`;
			else kids = maybe(2, words) || '';
			return `<div id=${me} style="${css}">${kids}</div>`;
		};
		const root = `display:flex;width:${20 + rnd(40)}px;${pick('flex-wrap:wrap;', 'flex-direction:column;', '')}${maybe(2, () => `height:${10 + rnd(14)}px;`)}`;
		return ['generated', `#${seed}.${k}`, '', `<div id=root style="${root}">${Array.from({ length: 1 + rnd(3) }, () => node(0, root.includes('column') ? 'column' : 'row', root.includes('column'))).join('')}</div>`];
	});
}
