// Grid layout: tracks, placement, sizing and alignment, and random trees that nest grids, flex containers and text.
import type { Case } from './case.ts';

export const gaps = new Set([
	// css keeps these declarations, which Chrome drops.
	'rows of different lengths are invalid',
	'an area that is no rectangle is invalid',
	// Chrome loses some of the space: it grows equal tracks as one, and orders them by their total.
	'repeated tracks with limits share space',
	// Chrome skips the rows of the long item, though the first of them with room is where the spec puts the wide one.
	'a wide item goes beside a long one',
]);

const b = (n: number) => Array.from({ length: n }, (_, i) => `<div id=${'abcdefgh'[i]}></div>`).join('');
const g = (css: string, n: number | string, group: string, name: string): Case => [group, name, `#p{display:grid;${css}`, `<div id=p>${typeof n === 'number' ? b(n) : n}</div>`];
const text = '<div id=a>one two</div><div id=b>three</div><div id=c>four five six</div><div id=d>x</div>';

export const cases: Case[] = [
	g('width:34px;grid-template-columns:1fr 1fr;align-items:baseline}#b{overflow:hidden;height:0}', '<div id=a></div><div id=b>abcde</div>', 'baseline', 'a clipped item keeps its baseline inside'),
	g('grid-template-columns:1fr 1fr;align-items:baseline}#a{height:25%;display:grid;align-content:end}', '<div id=a>abcdef</div><div id=b></div>', 'baseline', 'percentage height with its content at the end'),
	g('}#a{height:2px;display:grid;align-content:center;align-self:baseline}#b{height:5px}', '<div id=a>ab<div id=b></div></div>', 'baseline', 'above the top of the item'),
	g('align-items:start}#a{width:8px;max-height:4px;display:grid}#c{overflow:hidden}', '<div id=a><div id=b>abcd abcde</div><div id=c>abcdef abcdefgh abcde</div></div>', 'rows', 'max-height leaves the rows of an item that is not stretched'),
	g('width:31px;align-items:center}#a{max-width:3px;max-height:4px;display:flex;flex-direction:column}#b{min-height:0;display:grid}#c{border:1px solid;overflow:hidden}', '<div id=a><div id=b><div id=c>a ab abcde</div></div></div>', 'rows', 'a flex column shrinks them'),
	g('grid-template-columns:repeat(3,2px);grid-auto-rows:2px}#a{grid-area:1/1/4/2}#b{grid-area:1/3/2/4}#c{grid-area:2/3/3/4}#e{grid-column:span 2}', '<div id=a></div><div id=b></div><div id=c></div><div id=d></div><div id=e></div>', 'placement', 'a wide item goes beside a long one'),
	g('}#q{display:grid;grid-auto-rows:minmax(max-content,7px)}#a{grid-row:2/span 2}', '<div id=q><div id=a>ab</div></div>', 'tracks', 'repeated tracks with limits share space'),
	g('grid-template-columns:10px 25% 1fr 2fr;grid-auto-rows:2px}', 5, 'tracks', 'length, percentage and fr'),
	g('grid-template-columns:min-content max-content auto}', text, 'tracks', 'content keywords'),
	g('grid-template-columns:minmax(5px,10px) minmax(auto,1fr) minmax(min-content,8px) minmax(3px,max-content)}', text, 'tracks', 'minmax()'),
	g('grid-template-columns:minmax(20px,10px) 1fr;grid-auto-rows:1px}', 2, 'tracks', 'minmax() with a larger minimum'),
	g('grid-template-columns:fit-content(5px) fit-content(50%) fit-content(6px)}', text, 'tracks', 'fit-content()'),
	g('grid-template-columns:repeat(3,4px 1fr);grid-auto-rows:1px;gap:1px 2px}', 7, 'tracks', 'repeat() of several tracks'),
	g('grid-template-columns:repeat(auto-fill,12px);grid-auto-rows:1px;gap:3px}', 7, 'tracks', 'auto-fill'),
	g('grid-template-columns:repeat(auto-fill,minmax(12px,1fr));grid-auto-rows:1px}', 3, 'tracks', 'auto-fill with minmax()'),
	g('grid-template-columns:5px repeat(auto-fill,12px 3px) 1fr;grid-auto-rows:1px;gap:1px}', 7, 'tracks', 'auto-fill among other tracks'),
	g('grid-template-columns:repeat(auto-fit,minmax(12px,1fr));grid-auto-rows:1px;gap:2px}', 3, 'tracks', 'auto-fit drops empty tracks and their gaps'),
	g('grid-template-columns:repeat(auto-fit,10px);grid-auto-rows:1px;gap:2px;justify-content:center}#b{grid-column:5}#c{grid-column:-1}', 3, 'tracks', 'auto-fit with holes'),
	g('grid-template-columns:repeat(auto-fill,100px);grid-auto-rows:1px}', 2, 'tracks', 'auto-fill wider than the grid'),
	g('grid-template-rows:repeat(auto-fill,3px);height:10px;grid-auto-flow:column}', 4, 'tracks', 'auto-fill rows'),
	g('grid-template-rows:repeat(auto-fill,3px);min-height:10px;grid-auto-flow:column}', 5, 'tracks', 'auto-fill rows against min-height'),
	g('grid-template-rows:repeat(auto-fill,3px);max-height:10px;grid-auto-flow:column}', 5, 'tracks', 'auto-fill rows against max-height'),
	g('grid-auto-rows:1px 2px 3px;grid-template-rows:4px}', 6, 'tracks', 'grid-auto-rows pattern'),
	g('grid-auto-rows:1px 2px 3px;grid-template-rows:4px}#a{grid-row:-4}#b{grid-row:-5}#c{grid-row:-2}', 5, 'tracks', 'grid-auto-rows pattern before the template'),
	g('grid-auto-rows:1px 2px 3px;grid-template-rows:4px;grid-template-areas:"x" "y" "z"}', 5, 'tracks', 'grid-auto-rows pattern after areas'),
	g('grid-auto-flow:column;grid-auto-columns:3px 1fr;height:4px}', 4, 'tracks', 'grid-auto-columns'),
	g('grid-template-columns:.3fr .2fr;grid-auto-rows:1px}', 2, 'tracks', 'fr total below 1'),
	g('grid-template-columns:1fr 1fr;width:20px}', '<div id=a>unbreakableword</div><div id=b>x</div>', 'tracks', 'fr keeps its content minimum'),
	g('grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:20px}', '<div id=a>unbreakableword</div><div id=b>x</div>', 'tracks', 'minmax(0,1fr) does not'),
	g('grid-template-rows:1fr 2fr}', '<div id=a>a</div><div id=b>b b</div>', 'tracks', 'fr rows without a height'),
	g('grid-template-rows:1fr 2fr;min-height:12px}', 2, 'tracks', 'fr rows with min-height'),
	g('grid-template-rows:1fr 2fr;max-height:3px}#a,#b{height:4px}', 2, 'tracks', 'fr rows with max-height'),
	g('grid-template-rows:50% 25%}#a{height:4px}#b{height:2px}', 2, 'tracks', 'percentage rows without a height'),
	g('grid-template-rows:50% 25%;height:12px}', 2, 'tracks', 'percentage rows with a height'),
	g('row-gap:50%}#a{height:4px}#b{height:2px}', 2, 'tracks', 'percentage gap without a height'),
	g('grid-template:"h h" 2px "s m" 1fr / 10px 1fr;height:10px}#a{grid-area:m}#b{grid-area:h}#c{grid-area:s}', 3, 'areas', 'grid-template'),
	g('grid-template-areas:"x . y" "x z z";grid-auto-rows:2px;gap:1px}#a{grid-area:z}#b{grid-area:y}#c{grid-area:x}', 4, 'areas', 'empty cells and spans'),
	g('grid-template-areas:"x . y" "x z z";grid-auto-rows:2px}#a{grid-column:y}#b{grid-column:x-end/z-end}#c{grid-row:z-start;grid-column:2/span 2}', 3, 'areas', 'as lines'),
	g('grid-template-areas:"x y" "x";grid-auto-rows:2px}#a{grid-area:y}', 2, 'areas', 'rows of different lengths are invalid'),
	g('grid-template-areas:"x y" "y x";grid-auto-rows:2px}#a{grid-area:y}', 2, 'areas', 'an area that is no rectangle is invalid'),
	g('grid-template-columns:[a] 5px [b c] 6px [a] 7px [c];grid-auto-rows:1px}#a{grid-column:b/c 2}#b{grid-column:a 2}#c{grid-column:c -1}#d{grid-column:a/span c 2}', 5, 'placement', 'named lines'),
	g('grid-template-columns:repeat(3,[s] 5px [e] 2px);grid-auto-rows:1px}#a{grid-column:s 2/e 3}#b{grid-column:s -1}#c{grid-column:span s/e 2}#d{grid-column:s 5}', 4, 'placement', 'named lines in repeat()'),
	g('grid-template-columns:5px [m-start] 6px 7px [m-end] 8px;grid-auto-rows:1px}#a{grid-column:m}#b{grid-column:nope}', 2, 'placement', 'named lines make an area'),
	g('grid-template-columns:repeat(4,5px);grid-auto-rows:1px}#a{grid-column:2/4}#b{grid-column:-2}#c{grid-column:-3/-1}#d{grid-column:4/2}#e{grid-column:3/3}#f{grid-column:span 2/4}', 6, 'placement', 'line numbers and spans'),
	g('grid-template-columns:repeat(2,5px);grid-auto-columns:3px;grid-auto-rows:1px}#a{grid-column:-5}#b{grid-column:6}#c{grid-row:-3}', 5, 'placement', 'implicit lines on either side'),
	g('grid-template-columns:repeat(3,5px);grid-auto-rows:1px}#a{grid-column:span 2}#b{grid-column:span 2}#e{grid-row:span 2}', 7, 'placement', 'auto-placement leaves holes'),
	g('grid-template-columns:repeat(3,5px);grid-auto-rows:1px;grid-auto-flow:dense}#a{grid-column:span 2}#b{grid-column:span 2}#e{grid-row:span 2}', 7, 'placement', 'dense fills them'),
	g('grid-template-columns:repeat(3,5px);grid-auto-rows:1px}#b{grid-column:2}#c{grid-column:1}#d{grid-row:2}#e{grid-row:2}#f{grid-area:1/3}', 8, 'placement', 'items locked to a row or column'),
	g('grid-template-columns:repeat(3,5px);grid-auto-rows:1px;grid-auto-flow:row dense}#b{grid-column:2}#c{grid-column:1}#d{grid-row:2;grid-column-end:span 2}#e{grid-row:2}#f{grid-area:1/3}', 8, 'placement', 'locked items, dense'),
	g('grid-template-rows:repeat(3,1px);grid-auto-columns:4px;grid-auto-flow:column}#a{grid-row:span 2}#b{grid-row:span 2}#c{grid-column:3}', 7, 'placement', 'column flow'),
	g('grid-template-columns:repeat(2,5px);grid-auto-rows:1px}#a{grid-column:span 4}#b{grid-column:span 2}', 4, 'placement', 'a span wider than the grid'),
	g('grid-template-columns:repeat(3,5px);grid-auto-rows:1px}#a{order:2}#b{order:-1}#c{order:2}', 5, 'placement', 'order moves items'),
	g('grid-template-columns:auto auto}#a{grid-column:span 2;width:30px;height:1px}#b{width:5px;height:1px}#c{width:9px;height:1px}#p{width:max-content}', 3, 'spans', 'auto columns under a wide span'),
	g('grid-template-columns:5px auto min-content max-content;width:max-content}#a{grid-column:span 4}', '<div id=a>aaaa bbbb cccc dddd eeee ffff gggg</div><div id=b>a b</div><div id=c>a b</div><div id=d>a b</div><div id=e>a b</div>', 'spans', 'several kinds of track'),
	g('grid-template-columns:minmax(min-content,8px) minmax(auto,4px) auto}#a{grid-column:span 2}#b{grid-column:2/span 2}', '<div id=a>unbreakableword</div><div id=b>two words</div>', 'spans', 'past fixed maximums'),
	g('grid-template-columns:auto 1fr auto;width:30px}#a{grid-column:span 2}#b{grid-column:2/span 2}', '<div id=a>unbreakablewords-here</div><div id=b>unbreakable words</div><div id=c>x</div>', 'spans', 'over a flexible track'),
	g('grid-template-columns:1fr 3fr;width:max-content}#a{grid-column:span 2}', '<div id=a>unbreakablewords-here</div><div id=b>x</div><div id=c>yy</div>', 'spans', 'over flexible tracks in a content-sized grid'),
	g('grid-template-rows:auto auto;grid-template-columns:5px 5px}#a{grid-row:span 2;height:9px}#b{height:2px}#c{height:3px}', 3, 'spans', 'rows'),
	g('grid-template-columns:repeat(3,10px);grid-auto-rows:3px}#a{justify-self:center;width:4px}#b{justify-self:end;align-self:end;height:1px;width:3px}#c{justify-self:start}#d{align-self:center;height:1px}#e{align-self:start}#f{justify-self:right}', '<div id=a></div><div id=b></div><div id=c>ab</div><div id=d></div><div id=e>cd</div><div id=f>ef</div>', 'alignment', 'justify-self and align-self'),
	g('grid-template-columns:20px 20px;justify-items:end;align-items:end;grid-auto-rows:4px}#c{justify-self:stretch}#d{align-self:stretch}', text, 'alignment', 'justify-items and align-items'),
	g('grid-template-columns:20px 20px;grid-auto-rows:5px}#a{margin:auto;width:4px;height:1px}#b{margin-left:auto}#c{margin-top:auto}#d{margin:auto 2px 1px auto}', text, 'alignment', 'auto margins'),
	g('grid-template-columns:10px;grid-auto-rows:2px;justify-items:center}#a{width:14px}#b{justify-self:safe center;width:14px}#c{width:14px;margin:0 auto}#d{justify-self:end;width:14px}', 4, 'alignment', 'overflowing items'),
	...['start', 'end', 'center', 'space-between', 'space-around', 'space-evenly', 'stretch', 'left', 'right', 'flex-end', 'safe end'].flatMap((v): Case[] => [
		g(`grid-template-columns:10px auto 5px;grid-template-rows:2px auto;height:12px;justify-content:${v};align-content:${v === 'left' || v === 'right' ? 'end' : v};gap:1px}#d{grid-column:span 2}`, '<div id=a></div><div id=b>abc</div><div id=c></div><div id=d></div>', 'alignment', `content: ${v}`),
		g(`grid-template-columns:50px 40px;justify-content:${v};grid-auto-rows:1px}`, 2, 'alignment', `content, overflowing: ${v}`),
	]),
	g('grid-template-columns:repeat(3,6px);align-items:baseline}#a{padding-top:2px}#b{margin-top:1px}#c{height:1px}', '<div id=a>a</div><div id=b>b b b b b</div><div id=c></div><div id=d>d</div>', 'baseline', 'aligns a row'),
	g('grid-template-columns:repeat(3,6px)}#a{align-self:baseline;padding:2px 0}#b{align-self:baseline;height:5px}#d{align-self:baseline}', '<div id=a>a</div><div id=b>b</div><div id=c>c</div><div id=d>d</div>', 'baseline', 'some items of a row'),
	g('grid-template-columns:repeat(3,6px)}#a{align-self:last baseline}#b{height:5px}', '<div id=a>a</div><div id=b>b</div>', 'baseline', 'last baseline, alone'),
	['baseline', 'inline-grid sits on its first row', '#p{display:inline-grid;grid-template-columns:4px 4px}#a{padding-top:1px}', '<div id=o>x <span id=p><b id=a>a</b><b id=c>b</b><b id=d>c</b></span> <span id=t>y</span></div>'],
	['baseline', 'inline-grid with an aligned item', '#p{display:inline-grid;grid-template-columns:4px 4px}#a{padding-top:3px}#c{align-self:baseline;padding-top:1px}', '<div id=o>x <span id=p><b id=a>a</b><b id=c>b</b></span> <span id=t>y</span></div>'],
	['baseline', 'inline-grid without items', '#p{display:inline-grid;width:4px;height:3px}', '<div id=o>x <span id=p></span> <span id=t>y</span></div>'],
	['baseline', 'inline-block takes the first row too', '#q{display:inline-block}#p{display:grid;grid-template-columns:4px 4px}#d{padding-bottom:2px}', '<div id=o>x <span id=q><div id=p><b id=a>a</b><b id=c>b</b><b id=d>c</b></div></span> <span id=t>y</span></div>'],
	['baseline', 'inline-grid with an empty first item', '#p{display:inline-grid;grid-template-columns:4px 4px}#a{height:3px}', '<div id=o>x <span id=p><b id=a></b><b id=c>b</b></span> <span id=t>y</span></div>'],
	g('grid-template-columns:20px 20px;grid-auto-rows:6px}#a{width:50%;height:50%;padding:10%}#b{margin:10%;width:50%}#c{max-width:25%;min-height:50%}', 3, 'items', 'percentages count against the area'),
	g('grid-template-columns:20px}#a{height:50%}#b{height:3px}', '<div id=a>a</div><div id=b></div>', 'items', 'percentage height in an auto row'),
	g('grid-template-columns:auto auto;width:20px}#a{overflow:hidden}', '<div id=a>unbreakabletext</div><div id=b>alsounbreakable</div>', 'items', 'a clipped item has no automatic minimum'),
	g('grid-template-columns:auto auto;width:20px}#a{min-width:3px}#b{min-width:0}', '<div id=a>unbreakabletext</div><div id=b>alsounbreakable</div>', 'items', 'min-width replaces it'),
	g('grid-template-columns:minmax(auto,6px) auto;width:20px}', '<div id=a>unbreakabletext</div><div id=b>alsounbreakable</div>', 'items', 'a fixed maximum limits it'),
	g('grid-template-columns:auto auto;width:20px}#a{width:4px}#b{max-width:5px}', '<div id=a>unbreakabletext</div><div id=b>alsounbreakable</div>', 'items', 'width and max-width'),
	g('grid-template-columns:10px 10px}', 'text <span id=a>span</span> more text<div id=b>c</div>', 'items', 'text becomes an item'),
	g('grid-template-columns:10px 10px;justify-items:end;align-items:end}', 'text <span id=a>a span that wraps</span> more', 'items', 'text aligns like one'),
	g('grid-template-columns:20px}#a{height:4px}#c{height:50%}', '<div id=a><div id=c></div></div><div id=b><div id=d>x</div></div>', 'items', 'percentage child of an item'),
	g('grid-template-rows:4px;grid-template-columns:20px}#c{height:50%}', '<div id=a><div id=c></div></div>', 'items', 'percentage child of a stretched item'),
	g('grid-template-rows:4px;grid-template-columns:20px;align-items:start}#c{height:50%}', '<div id=a>x<div id=c></div></div>', 'items', 'percentage child of an item that is not stretched'),
	g('position:relative;grid-template-columns:10px 20px;grid-auto-rows:3px;padding:1px;gap:1px}#c{position:absolute;inset:0}#d{position:absolute;grid-column:2;grid-row:1;inset:0}#e{position:absolute;grid-area:2/1/auto/3;right:0;bottom:0;width:2px;height:1px}#f{position:absolute;grid-column:5;left:1px;width:2px;height:1px}', 6, 'absolute', 'against the grid area'),
	g('position:relative;grid-template-columns:10px 20px;grid-auto-rows:3px;padding:1px;border:1px solid}#c{position:absolute;width:2px;height:1px;grid-column:2;grid-row:2}#d{position:absolute;width:4px;height:2px;justify-self:end;align-self:end}#e{position:absolute;width:4px;height:1px;justify-self:center;grid-column:2}', 5, 'absolute', 'static position'),
	g('grid-template-columns:10px 20px;grid-auto-rows:4px;justify-items:end;align-items:end}#c{position:absolute;width:2px;height:1px;grid-column:2}', 3, 'absolute', 'static position, contained elsewhere'),
	g('position:relative;grid-template-columns:repeat(auto-fit,10px);grid-auto-rows:2px}#c{position:absolute;grid-column:2/4;inset:0}', 3, 'absolute', 'in collapsed tracks'),
	['intrinsic', 'in a flex row', '#q{display:flex}#p{display:grid;grid-template-columns:auto auto;gap:1px}', `<div id=q><div id=p>${text}</div><div id=z>z</div></div>`],
	['intrinsic', 'shrinks in a flex row', '#q{display:flex;width:14px}#p{display:grid;grid-template-columns:auto auto;gap:1px}', `<div id=q><div id=p>${text}</div><div id=z>zzzz</div></div>`],
	['intrinsic', 'fr columns share the largest', '#q{display:flex}#p{display:grid;grid-template-columns:1fr 2fr}', `<div id=q><div id=p>${text}</div><div id=z>z</div></div>`],
	['intrinsic', 'percentage columns', '#q{display:flex}#p{display:grid;grid-template-columns:50% 25%}', `<div id=q><div id=p>${text}</div><div id=z>z</div></div>`],
	['intrinsic', 'min-content', '#p{display:grid;width:min-content;grid-template-columns:auto 1fr minmax(2px,4px)}', `<div id=p>${text}</div>`],
	['intrinsic', 'inline-grid', '#p{display:inline-grid;grid-template-columns:auto 5px;gap:1px}', `<div id=o>ab <div id=p>${text}</div> cd</div>`],
	['intrinsic', 'auto-fill', '#q{display:flex}#p{display:grid;grid-template-columns:repeat(auto-fill,5px)}', `<div id=q><div id=p>${b(3)}</div></div>`],
	['intrinsic', 'auto-fill with max-width', '#q{display:flex}#p{display:grid;max-width:18px;grid-template-columns:repeat(auto-fill,5px)}', `<div id=q><div id=p>${b(3)}</div></div>`],
	['intrinsic', 'column flex item', '#q{display:flex;flex-direction:column;height:20px}#p{display:grid;flex:1;grid-template-rows:auto 1fr auto}', `<div id=q><div id=p>${text}</div><div id=z>z</div></div>`],
];

// Every kind of track, span, placement and alignment.
export function generated(count: number, seed = 1): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, f: () => string) => (r(100) < p ? f() : '');
	const times = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
	return times(count, (k): Case => {
		let id = 0;
		const words = () => times(1 + r(4), () => 'abcdefgh'.slice(0, 1 + r(8))).join(' ');
		const fixed = () => pick(`${r(9)}px`, `${r(15)}px`, `${pick(5, 12.5, 25, 50)}%`);
		const min = () => pick('auto', 'min-content', 'max-content', fixed());
		// Repeated tracks have no limit of their own, for the gap about sharing space between those.
		const plain = () => pick('auto', '1fr', '2fr', 'min-content', 'max-content', fixed());
		const track = () => pick('auto', 'auto', '1fr', '1fr', '2fr', '.5fr', 'min-content', 'max-content', fixed(), fixed(), `fit-content(${fixed()})`, `minmax(${min()},${pick(min(), '1fr', '3fr')})`);
		const list = (n: number, repeat: boolean) => (repeat && r(6) === 0 ? `${some(40, () => `${r(9)}px `)}repeat(${pick('auto-fill', 'auto-fit')},${pick(`${3 + r(9)}px`, `minmax(${4 + r(9)}px,1fr)`)})` : r(6) === 0 ? `repeat(${1 + r(3)},${times(1 + r(2), plain).join(' ')})` : times(n, track).join(' '));
		const line = () => pick(`${1 + r(4)}`, `${1 + r(4)}`, `-${1 + r(4)}`, `span ${1 + r(3)}`, 'auto');
		const box = () => `${some(12, () => `padding:${r(2)}px ${r(3)}px;`)}${some(6, () => 'border:1px solid;')}${some(12, () => 'overflow:hidden;')}${some(15, () => 'box-sizing:border-box;')}${some(18, () => `width:${pick(`${r(20)}px`, `${pick(25, 50, 75, 100)}%`)};`)}${some(18, () => `height:${pick(`${r(8)}px`, `${pick(25, 50, 75, 100)}%`)};`)}${some(8, () => `min-width:${r(12)}px;`)}${some(8, () => `max-width:${1 + r(20)}px;`)}${some(8, () => `min-height:${r(6)}px;`)}${some(8, () => `max-height:${1 + r(6)}px;`)}`;
		const content = 'space-between space-around space-evenly start end center stretch'.split(' ');
		const own = 'start end center stretch baseline'.split(' ');
		const node = (depth: number, parent: string): string => {
			const kind = depth === 0 ? 'grid' : depth > 2 ? 'text' : pick('text', 'text', 'text', 'grid', 'grid', 'flex', 'block', 'empty');
			let inside = kind;
			let css = depth ? box() : `width:${pick('auto', `${10 + r(60)}px`, 'max-content', 'min-content')};${some(40, () => `height:${4 + r(16)}px;`)}`;
			if (kind === 'grid') {
				css += `display:grid;${some(85, () => `grid-template-columns:${list(1 + r(4), true)};`)}${some(35, () => `grid-template-rows:${list(1 + r(3), false)};`)}`;
				css += some(20, () => `grid-auto-rows:${times(1 + r(2), plain).join(' ')};`) + some(15, () => `grid-auto-columns:${plain()};`);
				const flow = pick('', '', '', '', '', '', '', 'column', 'dense', 'column dense');
				if (flow) css += `grid-auto-flow:${flow};`;
				inside = `grid ${flow.startsWith('column') ? 'column' : 'row'} ${pick('wide', 'tall')}`;
				css += some(35, () => `gap:${r(3)}px ${r(3)}px;`);
				css += some(25, () => `justify-content:${pick(...content)};`) + some(25, () => `align-content:${pick(...content)};`);
				css += some(15, () => `justify-items:${pick('start', 'end', 'center', 'stretch')};`) + some(20, () => `align-items:${pick(...own)};`);
			} else if (kind === 'flex') css += `display:flex;flex-direction:${pick('row', 'column')};${some(30, () => 'gap:1px;')}`;
			if (parent.startsWith('grid')) {
				// Where items span several rows, those placed one after the other stay one column wide, and the reverse, for
				// the gap about a long item.
				const [, flow, shape] = parent.split(' ');
				const one = () => pick(`${1 + r(4)}`, `-${1 + r(4)}`, 'auto');
				const along = some(30, () => `${line()}/${line()}`);
				let lines = [along, some(25, () => (shape === 'wide' ? one() : `${line()}/${line()}`))];
				if (shape === 'tall' && !/(^|\/)-?\d/.test(along)) lines[0] = '';
				if (flow === 'column') lines = lines.reverse();
				css += (lines[0] && `grid-column:${lines[0]};`) + (lines[1] && `grid-row:${lines[1]};`);
				css += some(15, () => `justify-self:${pick('start', 'end', 'center', 'stretch')};`) + some(18, () => `align-self:${pick(...own)};`);
				css += some(12, () => `margin:${pick('1px', '0 1px', '1px 0 0 2px', '0 0 0 auto', 'auto 0 0 0', 'auto')};`) + some(8, () => `order:${r(3) - 1};`);
			} else if (parent === 'flex') css += some(50, () => `flex:${pick('1', '2', '0 0 auto', 'none')};`);
			const kids = kind === 'text' ? words() : kind === 'empty' ? '' : times(kind === 'grid' ? 1 + r(6) : 1 + r(2), () => node(depth + 1, inside)).join('');
			return `<div id=n${id++} style="${css}">${kids}</div>`;
		};
		return ['generated', `#${seed}.${k}`, '', node(0, '')];
	});
}
