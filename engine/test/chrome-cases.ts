// Layouts that chrome.ts lays out here and compares with Chrome's boxes, recorded in chrome.json by chrome-record.ts.
// Every element with an id is compared. 1px is one cell; there is no text, so fonts play no part.
export const W = 80;
export const H = 24;
export const BASE = 'html,body{display:block;margin:0;padding:0}div{display:block}html{width:80px;height:24px}';

export type Case = [group: string, name: string, css: string, html: string];

// Cases the engine is known to lay out differently. One that starts to match fails the test until it leaves this list.
export const GAPS = new Set([
	'margin collapsing: siblings',
	'margin collapsing: parent and first child',
	'margin:auto centers',
	'margin-left:auto',
	'justify-self in block',
	'align-content in block',
	'width:min-content',
	'width:max-content',
	'width:fit-content',
	'aspect-ratio',
	'inline-block sits in a line',
	'float left and right',
	'wrap',
	'wrap with align-content',
	'order',
	'align center on a half cell',
	'align-items baseline',
	'inline-flex shrinks to fit',
	'absolute child static position uses alignment',
	'fixed and fr tracks',
	'repeat() with gap',
	'sticky, already past its inset',
	'scale',
	'table',
	'multi-column',
]);

const b = (n: number) => Array.from({ length: n }, (_, i) => `<div id=${'abcdefgh'[i]}></div>`).join('');
export const cases: Case[] = [
 ['block','auto width, stacking','#p{padding:1px 2px;border:1px solid}#a,#b{height:2px}',`<div id=p>${b(2)}</div>`],
 ['block','margin collapsing: siblings','#a,#b{height:2px;margin:2px 0}',b(2)],
 ['block','margin collapsing: parent and first child','#p{height:5px}#a{height:2px;margin-top:3px}',`<div id=p>${b(1)}</div>`],
 ['block','margin:auto centers','#a{width:20px;height:2px;margin:0 auto}',b(1)],
 ['block','margin-left:auto','#a{width:20px;height:2px;margin-left:auto}',b(1)],
 ['block','percentage width and padding','#a{width:50%;padding:10%;height:2px}',b(1)],
 ['block','percentage height of definite parent','#p{height:10px}#a{height:50%}',`<div id=p>${b(1)}</div>`],
 ['block','min/max width','#a{max-width:30px;height:1px}#b{width:5px;min-width:12px;height:1px}',b(2)],
 ['block','min/max height','#a{height:9px;max-height:4px}#b{min-height:3px}',b(2)],
 ['block','box-sizing border-box','#a{box-sizing:border-box;width:20px;height:6px;padding:2px;border:1px solid}',b(1)],
 ['block','negative margin','#a,#b{height:3px}#b{margin-top:-2px}',b(2)],
 ['block','overflow hidden stops margin collapse','#p{overflow:hidden}#a{height:2px;margin:2px 0}',`<div id=p>${b(1)}</div>`],
 ['block','justify-self in block','#a{width:10px;height:1px;justify-self:center}',b(1)],
 ['block','align-content in block','#p{height:10px;align-content:center}#a{height:2px}',`<div id=p>${b(1)}</div>`],
 ['sizing','width:min-content','#p{width:min-content}#a{width:12px;height:1px}',`<div id=p>${b(1)}</div>`],
 ['sizing','width:max-content','#p{width:max-content;display:flex}#a,#b{width:12px;height:1px}',`<div id=p>${b(2)}</div>`],
 ['sizing','width:fit-content','#p{width:fit-content}#a{width:12px;height:1px}',`<div id=p>${b(1)}</div>`],
 ['sizing','aspect-ratio','#a{width:20px;aspect-ratio:4/1}',b(1)],
 ['sizing','calc() with percent','#a{width:calc(50% - 4px);height:1px}',b(1)],
 ['sizing','min()/clamp()','#a{width:min(50%,10px);height:1px}#b{width:clamp(5px,50%,30px);height:1px}',b(2)],
 ['inline','inline-block sits in a line','#a,#b{display:inline-block;width:10px;height:3px}','<div id=p style="line-height:0;font-size:0">'+b(2)+'</div>'],
 ['float','float left and right','#a{float:left;width:10px;height:3px}#b{float:right;width:10px;height:3px}#c{height:2px}',b(3)],
 ['float','clear','#a{float:left;width:10px;height:3px}#b{clear:both;height:2px}',b(2)],
 ['flex','grow and basis','#p{display:flex;height:4px}#a{flex:1}#b{flex:2}',`<div id=p>${b(2)}</div>`],
 ['flex','grow total below 1','#p{display:flex;height:4px}#a{flex:.25 1 0}#b{flex:.25 1 0}',`<div id=p>${b(2)}</div>`],
 ['flex','grow stops at max-width','#p{display:flex;height:4px}#a{flex:1;max-width:10px}#b{flex:1}',`<div id=p>${b(2)}</div>`],
 ['flex','shrink by basis','#p{display:flex;height:2px}#a{width:60px}#b{width:100px}',`<div id=p>${b(2)}</div>`],
 ['flex','shrink:0 overflows','#p{display:flex;height:2px}#a{width:60px;flex-shrink:0}#b{width:60px}',`<div id=p>${b(2)}</div>`],
 ['flex','min-width stops shrinking','#p{display:flex;height:2px}#a{width:60px;min-width:50px}#b{width:60px}',`<div id=p>${b(2)}</div>`],
 ['flex','automatic minimum from content','#p{display:flex;height:2px}#a{flex:1 1 0}#c{width:50px;height:1px}#b{flex:1 1 0}',`<div id=p><div id=a><div id=c></div></div><div id=b></div></div>`],
 ['flex','column: min-height stops shrinking','#p{display:flex;flex-direction:column;height:10px}#a{height:10px;min-height:8px}#b{height:10px}',`<div id=p>${b(2)}</div>`],
 ['flex','column: automatic minimum','#p{display:flex;flex-direction:column;height:10px}#a{height:auto}#c{height:8px}#b{height:10px}',`<div id=p><div id=a><div id=c></div></div><div id=b></div></div>`],
 ['flex','column grow','#p{display:flex;flex-direction:column;height:20px}#a{flex:1}#b{height:4px}',`<div id=p>${b(2)}</div>`],
 ['flex','column max-height while growing','#p{display:flex;flex-direction:column;height:20px}#a{flex:1;max-height:5px}#b{flex:1}',`<div id=p>${b(2)}</div>`],
 ['flex','row-reverse','#p{display:flex;flex-direction:row-reverse}#a,#b{width:10px;height:1px}',`<div id=p>${b(2)}</div>`],
 ['flex','column-reverse','#p{display:flex;flex-direction:column-reverse;height:10px}#a,#b{height:2px}',`<div id=p>${b(2)}</div>`],
 ['flex','wrap','#p{display:flex;flex-wrap:wrap}#a,#b,#c{width:30px;height:2px}',`<div id=p>${b(3)}</div>`],
 ['flex','wrap with align-content','#p{display:flex;flex-wrap:wrap;height:12px;align-content:center}#a,#b,#c{width:30px;height:2px}',`<div id=p>${b(3)}</div>`],
 ['flex','order','#p{display:flex}#a,#b{width:10px;height:1px}#a{order:2}',`<div id=p>${b(2)}</div>`],
 ['flex','gap','#p{display:flex;gap:3px}#a,#b{width:10px;height:1px}',`<div id=p>${b(2)}</div>`],
 ['flex','justify-content center','#p{display:flex;justify-content:center}#a,#b{width:10px;height:1px}',`<div id=p>${b(2)}</div>`],
 ['flex','justify-content center, overflowing','#p{display:flex;justify-content:center;width:20px}#a,#b{width:16px;height:1px;flex-shrink:0}',`<div id=p>${b(2)}</div>`],
 ['flex','justify-content end, overflowing','#p{display:flex;justify-content:flex-end;width:20px}#a,#b{width:16px;height:1px;flex-shrink:0}',`<div id=p>${b(2)}</div>`],
 ['flex','space-between/around/evenly','#p,#q,#r{display:flex}#p{justify-content:space-between}#q{justify-content:space-around}#r{justify-content:space-evenly}i{display:block;width:10px;height:1px}','<div id=p><i id=a></i><i id=b></i></div><div id=q><i id=c></i><i id=d></i></div><div id=r><i id=e></i><i id=f></i></div>'],
 ['flex','align-items center/end/stretch','#p{display:flex;height:8px;align-items:center}#a{width:5px;height:2px}#b{width:5px;height:2px;align-self:flex-end}#c{width:5px;align-self:stretch}',`<div id=p>${b(3)}</div>`],
 ['flex','align center on a half cell','#p{display:flex;height:5px;align-items:center}#a{width:5px;height:2px}',`<div id=p>${b(1)}</div>`],
 ['flex','stretch respects max-height','#p{display:flex;height:8px}#a{width:5px;max-height:3px}',`<div id=p>${b(1)}</div>`],
 ['flex','align-items baseline','#p{display:flex;align-items:baseline}#a{width:5px;height:4px}#b{width:5px;height:2px}',`<div id=p>${b(2)}</div>`],
 ['flex','auto margins','#p{display:flex;height:4px}#a{width:5px;height:2px;margin:auto}#b{width:5px;margin-left:auto}',`<div id=p>${b(2)}</div>`],
 ['flex','nested flex, percent child','#p{display:flex;height:10px}#a{flex:1;display:flex}#b{width:20px}#c{width:50%;height:50%}',`<div id=p><div id=a><div id=c></div></div><div id=b></div></div>`],
 ['flex','inline-flex shrinks to fit','#p{display:inline-flex}#a{width:10px;height:1px}',`<div style="font-size:0;line-height:0"><div id=p>${b(1)}</div></div>`],
 ['flex','absolute child static position uses alignment','#p{display:flex;position:relative;height:10px;justify-content:center;align-items:center}#a{position:absolute;width:10px;height:2px}',`<div id=p>${b(1)}</div>`],
 ['grid','fixed and fr tracks','#p{display:grid;grid-template-columns:20px 1fr 1fr;grid-auto-rows:2px}',`<div id=p>${b(4)}</div>`],
 ['grid','repeat() with gap','#p{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;grid-auto-rows:2px}',`<div id=p>${b(5)}</div>`],
 ['position','relative','#a,#b{height:2px}#a{position:relative;top:1px;left:3px}',b(2)],
 ['position','absolute insets stretch','#p{position:relative;height:10px}#a{position:absolute;inset:1px 2px}',`<div id=p>${b(1)}</div>`],
 ['position','absolute right/bottom','#p{position:relative;height:10px;border:1px solid}#a{position:absolute;right:1px;bottom:1px;width:5px;height:2px}',`<div id=p>${b(1)}</div>`],
 ['position','absolute percent against padding box','#p{position:relative;height:10px;padding:2px}#a{position:absolute;left:50%;width:50%;height:50%}',`<div id=p>${b(1)}</div>`],
 ['position','fixed','#a{position:fixed;right:0;bottom:0;width:5px;height:2px}',b(1)],
 ['position','sticky at rest','#p{height:10px;overflow:auto}#a{position:sticky;top:1px;height:2px}#b{height:4px}',`<div id=p>${b(2)}</div>`],
 ['position','sticky, already past its inset','#s{height:5px}#a{position:sticky;top:1px;height:2px}','<div id=s></div><div id=a></div>'],
 ['transform','translate','#a{width:10px;height:2px;transform:translate(3px,50%)}',b(1)],
 ['transform','scale','#a{width:10px;height:2px;transform:scale(2)}',b(1)],
 ['display','table','#p{display:table;border-spacing:0}.r{display:table-row}.c{display:table-cell;padding:0}.c i{display:block;width:10px;height:1px}','<div id=p><div class=r id=a><div class=c id=b><i></i></div><div class=c id=c><i></i></div></div></div>'],
 ['display','contents','#p{display:flex}.x{display:contents}#a,#b{width:10px;height:1px}',`<div id=p><div class=x>${b(2)}</div></div>`],
 ['display','multi-column','#p{columns:2;column-gap:0;height:4px;column-fill:auto}#a,#b{height:4px}',`<div id=p>${b(2)}</div>`],
 ['flex','row-reverse with justify-content','#p,#q,#r{display:flex;flex-direction:row-reverse}#p{justify-content:flex-end}#q{justify-content:end}#r{justify-content:start}i{display:block;width:10px;height:1px}','<div id=p><i id=a></i><i id=b></i></div><div id=q><i id=c></i><i id=d></i></div><div id=r><i id=e></i><i id=f></i></div>'],
 ['flex','row-reverse, overflowing','#p{display:flex;flex-direction:row-reverse;width:20px}#a,#b{width:16px;height:1px;flex-shrink:0}',`<div id=p>${b(2)}</div>`],
 ['flex','space-between, overflowing','#p{display:flex;justify-content:space-between;width:20px}#a,#b{width:16px;height:1px;flex-shrink:0}',`<div id=p>${b(2)}</div>`],
 ['flex','space-around, overflowing','#p{display:flex;justify-content:space-around;width:20px}#a,#b{width:16px;height:1px;flex-shrink:0}',`<div id=p>${b(2)}</div>`],
 ['flex','column with min-height grows its items','#p{display:flex;flex-direction:column;min-height:12px}#a{flex:1}#b{height:2px}',`<div id=p>${b(2)}</div>`],
 ['flex','row with min-height stretches its items','#p{display:flex;min-height:6px}#a{width:4px}#b{width:4px;height:2px}',`<div id=p>${b(2)}</div>`],
 ['flex','column with max-height shrinks its items','#p{display:flex;flex-direction:column;max-height:6px}#a{height:6px}#b{height:6px}',`<div id=p>${b(2)}</div>`],
 ['flex','shrink weighs the content box','#p{display:flex;width:40px;height:2px}#a{width:30px;padding:0 5px}#b{width:30px}',`<div id=p>${b(2)}</div>`],
 ['flex','flex-basis over width','#p{display:flex;height:2px}#a{width:30px;flex-basis:10px}#b{width:10px;flex-basis:content}#c{width:7px;height:1px}','<div id=p><div id=a></div><div id=b><div id=c></div></div></div>'],
];

// Random nested flex containers from a fixed seed. Sizes are whole cells, so rounding differences stay small. No item centers
// itself with two auto margins: the engine rounds that to a whole cell.
export function generated(count: number, seed = 1): Case[] {
	let s = seed;
	const rnd = (n: number) => {
		s = (Math.imul(s, 1103515245) + 12345) >>> 0;
		return (s >>> 8) % n;
	};
	const pick = <T>(...xs: T[]): T => xs[rnd(xs.length)]!;
	const maybe = (n: number, f: () => string) => (rnd(n) === 0 ? f() : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const node = (depth: number, inFlex: boolean): string => {
			const flex = depth < 3 && rnd(4) !== 0;
			let css = '';
			if (flex) {
				css += `display:flex;flex-direction:${pick('row', 'row', 'column', 'column', 'row-reverse', 'column-reverse')};`;
				css += maybe(3, () => `justify-content:${pick('center', 'flex-end', 'space-between', 'space-around', 'space-evenly', 'end', 'start')};`);
				css += maybe(3, () => `align-items:${pick('flex-start', 'flex-end', 'stretch')};`);
				css += maybe(3, () => `gap:${rnd(3) + 1}px;`);
			}
			css += maybe(3, () => `width:${pick(`${rnd(40) + 1}px`, `${(rnd(4) + 1) * 25}%`)};`);
			css += maybe(3, () => `height:${pick(`${rnd(12) + 1}px`, `${(rnd(4) + 1) * 25}%`)};`);
			css += maybe(6, () => `min-width:${rnd(20)}px;`) + maybe(6, () => `max-width:${rnd(30) + 1}px;`);
			css += maybe(6, () => `min-height:${rnd(8)}px;`) + maybe(6, () => `max-height:${rnd(10) + 1}px;`);
			css += maybe(5, () => `padding:${rnd(2)}px ${rnd(3)}px;`) + maybe(8, () => 'border:1px solid;') + maybe(5, () => 'box-sizing:border-box;');
			css += maybe(8, () => 'overflow:hidden;');
			if (inFlex) {
				css += maybe(2, () => `flex:${pick('1', '2', '0 0 auto', '1 1 auto', '.3 1 0px', '1 2 10px', '0 3 auto', 'none')};`);
				css += maybe(6, () => `margin:${pick('0 1px', '1px 0', '0 0 0 auto', 'auto 0 0 0', '0 auto 0 0')};`);
				css += maybe(6, () => `align-self:${pick('flex-start', 'flex-end', 'stretch')};`);
			}
			const me = `n${id++}`;
			const kids = flex ? Array.from({ length: rnd(3) + 1 }, () => node(depth + 1, true)).join('') : depth < 3 && rnd(3) === 0 ? node(depth + 1, false) : '';
			return `<div id=${me} style="${css}">${kids}</div>`;
		};
		return ['generated', `#${seed}.${k}`, '#root{display:flex;width:60px;height:20px}', `<div id=root>${node(0, true)}${rnd(2) ? node(1, true) : ''}</div>`];
	});
}
