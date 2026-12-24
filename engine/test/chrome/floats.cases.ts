// Floats and clear: placement, lines beside them, formatting contexts and intrinsic widths.
import type { Case } from './case.ts';

const u = 'u{display:block;float:left;width:5px;height:3px}';
const long = 'aa bbb cccc dd eeeee f ggg hh iiii jj kkk';
export const gaps = new Set([
	// Chrome puts the line in the narrow gap at the right, past room for it at the left. CSS puts it at the left.
	'a gap above two floats that dropped',
	// Chrome gives a box with no room beside floats on both sides a place among them; here it goes below.
	'no room between floats wider than their container',
	// After an empty clearing block, Chrome puts what follows another one, which holds only floats, at the top.
	'a second clearing block with only floats',
]);

export const cases: Case[] = [
	['float', 'align-content keeps floats inside', '#p{height:12px;align-content:center}#a{float:left;width:10px;height:4px}#b{height:2px}', '<div id=p><div id=a></div><div id=b></div></div><div id=c>x</div>'],
	['float', 'align-content end, a float taller than the box', '#p{height:4px;align-content:end}#a{float:left;width:10px;height:7px}', '<div id=p><div id=a></div>ab</div><div id=c>xy</div>'],
	['float', 'align-content moves lines and what floats in them', '#p{height:12px;align-content:end}#a{float:right;width:10px;height:3px}', '<div id=p>ab <div id=a></div>cd</div>'],
	['float', 'aspect-ratio of a float', '#a{float:left;height:4px;aspect-ratio:3/1}#b{float:right;width:12px;aspect-ratio:4/1}', '<div id=a></div><div id=b></div><div id=c>abc</div>'],
	['float', 'aspect-ratio beside a float', '#a{float:left;width:30px;height:4px}#b{display:flow-root;height:4px;aspect-ratio:3/1}#c{overflow:hidden;aspect-ratio:10/1}', '<div id=a></div><div id=b></div><div id=c></div>'],
	['float', 'wrapping flex beside a float', '#a{float:left;width:30px;height:4px}#b{display:flex;flex-wrap:wrap}#b>div{width:30px;height:2px}', '<div id=a></div><div id=b><div id=c></div><div id=d></div><div id=e></div></div>'],
	['float', 'wrapping flex floats', '#a{float:left;display:flex;flex-wrap:wrap;max-width:70px}#a>div{width:30px;height:2px}', '<div id=a><div id=c></div><div id=d></div><div id=e></div></div><div id=f>ab</div>'],
	['float', 'relative baseline item', '#p{display:inline-flex;align-items:baseline}#a{position:relative;top:3px}', '<div id=q>x<div id=p><div id=a>a</div><div id=b>b</div></div></div>'],
	['gap', 'a gap above two floats that dropped', `${u}#a{width:8px;height:2px}#c{width:3px}#d{width:14px;height:1px}#e{float:right;width:9px;height:1px}#p{width:16px}#z{height:2px}`, '<div id=p><u id=a></u><div id=z></div><u id=c></u><u id=d></u><u id=e></u><span id=s>a</span> <span id=t>abcdefgh</span></div>'],
	['gap', 'no room between floats wider than their container', `${u}#p{width:5px}#a{width:9px}#b{float:right;height:1px}`, '<div id=p><u id=a></u><u id=b></u></div><span id=s>abc</span>'],
	['gap', 'a second clearing block with only floats', `${u}#o,#x{height:0}#z,#b{clear:both}#c{clear:right}`, '<div id=p><u id=o></u><div id=z></div><u id=a></u><div id=b><u id=x></u><div id=c></div></div><div id=s>x</div></div>'],
	['lines', 'centers in a room of odd width', `${u}#a{width:4px}#p{width:20px;text-align:center}`, '<div id=p><u id=a></u><span id=s>ccccc</span></div>'],
	['place', 'left ones side by side', `${u}#p{width:20px}`, '<div id=p><u id=a></u><u id=b></u><u id=c></u></div>'],
	['place', 'left and right', `${u}#b{float:right}#p{width:20px}`, '<div id=p><u id=a></u><u id=b></u></div>'],
	['place', 'inline-start and inline-end', `${u}#a{float:inline-start}#b{float:inline-end}#p{width:20px}`, '<div id=p><u id=a></u><u id=b></u></div>'],
	['place', 'drops below when it does not fit', `${u}#p{width:12px}#b{height:1px}`, '<div id=p><u id=a></u><u id=b></u><u id=c></u></div>'],
	['place', 'never above an earlier float', `${u}#p{width:12px}#b{width:10px}#c{float:right;width:2px}`, '<div id=p><u id=a></u><u id=b></u><u id=c></u></div>'],
	['place', 'too wide for its container', `${u}#p{width:10px;margin-left:10px}#b,#c{width:15px}#c{float:right}`, '<div id=p><u id=a></u><u id=b></u><u id=c></u></div>'],
	['place', 'margins, padding and border', `${u}#p{width:30px}u{margin:1px 2px;padding:1px;border:1px solid}`, `<div id=p><u id=a></u><u id=b></u><span id=s>${long}</span></div>`],
	['place', 'negative margins', `${u}#p{width:10px;margin:2px}u{margin:-1px 0 0 -2px}`, '<div id=p><u id=a></u><span id=s>ab cd ef gh</span></div>'],
	['place', 'percentage widths', 'u{display:block;float:left;width:33.333333%;height:1px}#p{width:40px}', '<div id=p><u id=a></u><u id=b></u><u id=c></u></div>'],
	['place', 'shrinks to fit', '#a{float:left}#p{width:20px}', '<div id=p><span id=a>one two</span><span id=s>three</span></div>'],
	['place', 'shrinks to its container', '#a{float:left}#p{width:12px}', `<div id=p><span id=a>${long}</span><span id=s>three</span></div>`],
	['place', 'inside an inline element', `${u}#p{width:20px}`, `<div id=p><b id=q>ab <u id=a></u>cd</b> <span id=s>${long}</span></div>`],
	['place', 'relatively positioned', `${u}#a{position:relative;left:3px;top:1px}#p{width:20px}`, `<div id=p><u id=a></u><u id=b></u><span id=s>${long}</span></div>`],
	['place', 'left float of a wider block', `${u}#q{margin-left:30px}#p{width:20px}#b{width:3px;height:1px}`, '<div id=q><u id=a></u></div><div id=p><u id=b></u><span id=s>abc</span></div>'],
	['place', 'an empty one takes no room', '#a{float:left;width:2px}#p{width:20px}', '<div id=p><b id=a></b><span id=s>abc</span></div>'],
	['place', 'ignored on flex items', `${u}#p{display:flex}`, '<div id=p><u id=a></u><u id=b></u></div>'],
	['place', 'ignored on absolute boxes', `${u}#a{position:absolute}#p{width:20px}`, '<div id=p><u id=a></u><span id=s>abc</span></div>'],

	['lines', 'shorten beside and then widen', `${u}#p{width:14px}`, `<div id=p><u id=a></u><span id=s>${long}</span></div>`],
	['lines', 'between left and right', `${u}#b{float:right;height:1px}#p{width:20px}`, `<div id=p><u id=a></u><u id=b></u><span id=s>${long}</span></div>`],
	['lines', 'align right beside a right float', `${u}#a{float:right}#p{width:14px;text-align:right}`, `<div id=p><u id=a></u><span id=s>${long}</span></div>`],
	['lines', 'a long word drops below', `${u}#p{width:10px}`, '<div id=p><u id=a></u><span id=s>abcdefg hi</span></div>'],
	['lines', 'nowrap does not drop', `${u}#p{width:10px;white-space:nowrap}`, '<div id=p><u id=a></u><span id=s>abcdefg hi</span></div>'],
	['lines', 'float met in a line that has room', `${u}#p{width:20px}`, '<div id=p>ab <span id=s>cd</span> <u id=a></u><span id=t>ef gh ijklmn op qr</span></div>'],
	['lines', 'float met in a full line', `${u}#p{width:10px}`, '<div id=p>ab <span id=s>cdef</span> <u id=a></u><span id=t>ef gh ijk op qr</span></div>'],
	['lines', 'fits but for the space before it', `${u}#p{width:9px}`, '<div id=p><span id=s>abcd</span> <u id=a></u><span id=t>ef</span></div>'],
	['lines', 'later ones wait for one that waits', `${u}#a{width:8px;height:2px}#b{width:1px}#p{width:10px}`, '<div id=p><span id=s>abcd</span> <u id=a></u><u id=b></u><span id=t>ef gh ij kl mn</span></div>'],
	['lines', 'float in a word that wraps goes along', `${u}#a{width:1px;height:1px}#p{width:10px}`, '<div id=p>aaa <span id=s>bb</span><u id=a></u><span id=t>ccccc</span> <span id=v>dd</span></div>'],
	['lines', 'float after the last word stays', `${u}#a{width:2px;height:1px}#p{width:10px}`, '<div id=p>aaa bb <u id=a></u><span id=t>ccccc</span> <span id=v>dd</span></div>'],
	['lines', 'float ends the text', `${u}#p{width:10px}`, '<div id=p><span id=s>aaa bb cc</span> <u id=a></u></div><div id=q>dd ee ff gg</div>'],
	['lines', 'tall inline-block drops past a lower float', `${u}#p{width:20px}#a{width:12px;height:2px}#b{width:14px}i{display:inline-block;width:7px;height:4px}`, '<div id=p><u id=a></u><u id=b></u><i id=i></i></div>'],
	['lines', 'float between inline-blocks', `${u}#a{width:2px;height:1px}#p{width:10px}i{display:inline-block;width:4px;height:2px}`, '<div id=p><i id=i></i><u id=a></u><i id=j></i><i id=k></i></div>'],

	['context', 'reaches into later blocks', `${u}#p,#q{width:14px}`, `<div id=p><u id=a></u><span id=s>ab</span></div><div id=q><span id=t>${long}</span></div>`],
	['context', 'a block does not grow to hold it', `${u}`, '<div id=p><u id=a></u></div><div id=q><span id=s>x</span></div>'],
	...['display:flow-root', 'overflow:hidden', 'float:left', 'display:flex;flex-direction:column', 'display:inline-block', 'position:absolute'].flatMap((v): Case[] => [
		['context', `holds its own: ${v}`, `${u}#p{${v}}`, '<div id=p><div id=r><u id=a></u></div></div><div id=q><span id=s>x</span></div>'],
		['context', `beside a float: ${v}`, `${u}#c{${v}}#p{width:12px}`, `<div id=p><u id=a></u><div id=c><span id=s>${long}</span></div></div>`],
		['context', `drops below: ${v}`, `${u}#c{width:10px;${v}}#p{width:12px}`, `<div id=p><u id=a></u><div id=c><span id=s>${long}</span></div></div>`],
	]),
	['context', 'overflow: clip is no context', `${u}#c{overflow:clip}`, '<u id=a></u><div id=c><span id=s>abc</span></div>'],
	['context', 'its margins overlap floats', `${u}#c{display:flow-root;margin:0 1px 0 2px}#p{width:14px}`, `<div id=p><u id=a></u><div id=c><span id=s>${long}</span></div></div>`],
	['context', 'takes no width when none is left', `${u}#c{display:flow-root;height:3px}#p{width:5px}`, '<div id=p><u id=a></u><div id=c></div></div>'],
	['context', 'padding wider than the room', `${u}#c{display:flow-root;height:3px;padding:0 2px}#p{width:8px}`, '<div id=p><u id=a></u><div id=c></div></div>'],
	['context', 'too tall to stay above a lower float', `${u}#a{width:12px;height:2px}#b{float:right;width:12px}#c{display:flow-root;height:4px}#p{width:20px}`, '<div id=p><u id=a></u><u id=b></u><div id=c></div></div>'],
	['context', 'short enough to stay above a lower float', `${u}#a{width:12px;height:2px}#b{float:right;width:12px}#c{display:flow-root;height:2px}#p{width:20px}`, '<div id=p><u id=a></u><u id=b></u><div id=c></div></div>'],
	['context', 'wraps taller beside a lower float', `${u}#a{width:4px;height:2px}#b{float:right;width:18px}#c{display:flow-root}#p{width:20px}`, `<div id=p><u id=a></u><u id=b></u><div id=c><span id=s>${long}</span></div></div>`],
	['context', 'from a relatively positioned block', `${u}#q{position:relative;top:2px;left:3px}`, '<div id=q><u id=a></u></div><div id=p><span id=s>abc</span></div>'],
	['context', 'into a relatively positioned block', `${u}#p{position:relative;top:1px;left:3px;width:12px}`, `<u id=a></u><div id=p><span id=s>${long}</span><u id=b></u></div>`],

	...['left', 'right', 'both', 'inline-start', 'inline-end'].flatMap((v): Case[] => [
		['clear', `block clears ${v}`, `${u}#b{float:right;height:5px}#c{clear:${v};height:1px}`, '<u id=a></u><u id=b></u><div id=c></div>'],
		['clear', `float clears ${v}`, `${u}#b{float:right;height:5px}#c{clear:${v}}`, '<u id=a></u><u id=b></u><u id=c></u>'],
	]),
	['clear', 'margin inside the clearance', `${u}#c{clear:left;margin-top:2px;height:1px}`, '<u id=a></u><div id=c></div>'],
	['clear', 'margin past the clearance', `${u}#c{clear:left;margin-top:6px;height:1px}`, '<div>x</div><u id=a></u><div id=c></div>'],
	['clear', 'a flow-root', `${u}#c{clear:left;display:flow-root;height:1px}`, '<u id=a></u><div id=c></div>'],
	['clear', 'a float met in a line', `${u}#b{clear:left}#p{width:20px}`, '<div id=p><u id=a></u>ab <u id=b></u><span id=s>cd</span></div>'],
	['clear', 'only its own context', `${u}#q{display:flow-root}#c{clear:both;height:1px}`, '<u id=a></u><div id=q><div id=c></div></div>'],
	['clear', 'on flex items does nothing', `${u}#q{display:flex}#c{clear:both;height:1px}`, '<u id=a></u><div id=q><div id=c></div></div>'],

	...['width:max-content', 'width:min-content', 'float:left'].flatMap((v): Case[] => [
		['intrinsic', `floats and text: ${v}`, `#q{${v}}#a{float:left}#b{float:right}`, '<div id=q><b id=a>one two</b><b id=b>three</b><span id=s>four five</span></div>'],
		['intrinsic', `float in text: ${v}`, `#q{${v}}#a{float:left}`, '<div id=q>ab cd <b id=a>one two</b><span id=s>four five</span></div>'],
		['intrinsic', `float beside a flow-root: ${v}`, `#q{${v}}#a{float:left}#c{display:flow-root;margin:0 2px}`, '<div id=q><b id=a>one two</b><div id=c>four five</div></div>'],
		['intrinsic', `float beside a block: ${v}`, `#q{${v}}#a{float:left}`, '<div id=q><b id=a>one two</b><div id=c>four five</div></div>'],
		['intrinsic', `clearing float: ${v}`, `#q{${v}}#a,#b,#c{float:left}#b{clear:left}`, '<div id=q><b id=a>one two</b><b id=b>one two three</b><b id=c>x</b></div>'],
	]),
	...([
		['in text, clear the other side', 'abc <u id=b></u> <u id=c></u>'],
		['before text, clear a side before the last', '<u id=a></u><u id=b></u><u id=c></u><span id=s>x</span>'],
		['on their own, clear a side before the last', '<u id=a></u><u id=b></u><u id=c></u>'],
		['before a block, clear a side before the last', '<u id=a></u><u id=b></u><u id=c></u><div id=d></div>'],
		['either side of text, clear', '<u id=a></u><span id=s>x</span> <u id=c style="float:left"></u>'],
		['either side of text, clear the other side', '<u id=b></u><span id=s>x</span> <u id=c></u>'],
		['after a block, clear in text', '<u id=a></u><div id=d>y</div><span id=s>x</span> <u id=c style="float:left"></u>'],
	] as const).map(([name, html]): Case => ['intrinsic', `floats ${name}`, `${u}#q{float:left}#a{width:3px}#b{float:right;width:4px}#c{float:right;width:2px;clear:left}`, `<div id=q>${html}</div>`]),
];

// Where a page has room for no float beside others twice over, Chrome may put lines and boxes in the wrong gap (see the
// gaps), so these trees clear all floats after each one that drops or that a block too short for it holds. They also keep
// floats within their containers.
interface Context {
	/** The width there is for floats, and how much of it the ones since the last clear may take. */
	width: number;
	used: number;
	dropped: boolean;
	/** Whether width is the container's: false inside boxes sized by their content, where percentages say little. */
	known: boolean;
}

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: string) => (r(100) < p ? v : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		// How many things with a height there are, floats aside.
		let solid = 0;
		// Lines align to whole cells, so aligned ones match Chrome's only where every width is whole.
		const right = r(3) === 0;
		const words = (n: number) => Array.from({ length: 1 + r(n) }, () => 'abcdefgh'.slice(0, 1 + r(8))).join(' ');
		const inner = (c: Context, width: number, known = c.known): Context => ({ width, known, used: 0, dropped: false });
		const clear = (c: Context) => {
			c.used = 0;
			c.dropped = false;
			return 'clear:both;';
		};
		const float = (c: Context, depth: number): string => {
			const text = r(3) === 0 ? words(3) : '';
			const margin = r(3) ? [0, 0, 0, 0] : [r(2), r(3), r(3), r(2)];
			const pad = r(6) ? 0 : r(3);
			const room = Math.floor(c.width) - margin[1]! - margin[3]! - pad * 2;
			if (room < 1 || c.dropped) return '';
			let w = 1 + r(Math.min(12, room));
			let width = `width:${w}px;`;
			if (c.known && !right && r(3) === 0) {
				const share = 10 + r(Math.max(1, Math.floor((room / c.width) * 100) - 10));
				if (share * c.width <= room * 100) [w, width] = [(c.width * share) / 100, `width:${share}%;`];
			} else if (text && r(2)) {
				if (!c.known && text.length > 8) return '';
				[w, width] = [Math.min(room, text.length), ''];
			}
			const cleared = c.used > 0 ? some(20, `clear:${pick('left', 'right', 'both')};`) : '';
			const all = w + margin[1]! + margin[3]! + pad * 2;
			c.dropped = cleared !== '' || c.used + all > c.width;
			c.used += all;
			const style = `float:${pick('left', 'left', 'right', 'inline-start', 'inline-end')};${width}${text ? 'white-space:normal;' : `height:${1 + r(5)}px;`}${cleared}${margin.some(Boolean) ? `margin:${margin.map((m) => `${m}px`).join(' ')};` : ''}${pad ? `padding:${r(2)}px ${pad}px;` : ''}${some(8, 'position:relative;left:1px;top:1px;')}`;
			return `<span id=n${id++} style="${style}">${text}${depth < 2 && width && w > 5 && r(6) === 0 ? flow(inner(c, w, true), depth + 1) : ''}</span>`;
		};
		const text = (c: Context, depth: number): string => Array.from({ length: 1 + r(4) }, () => {
			if (r(4) === 0) return float(c, depth);
			solid++;
			if (r(6) === 0) return `<span id=n${id++} style="display:inline-block;${some(60, `width:${2 + r(6)}px;`)}height:${1 + r(3)}px"></span>`;
			return `<span id=n${id++}>${words(6)}</span>`;
		}).join(' ');
		const flow = (c: Context, depth: number): string => Array.from({ length: 1 + r(4) }, () => {
			const kind = r(10);
			if (kind < 4) return float(c, depth);
			const cleared = c.dropped || r(6) === 0 ? clear(c) : c.used > 0 ? some(10, `clear:${pick('left', 'right')};`) : '';
			if (kind < 6) return `<div id=n${id++} style="${cleared}${right ? some(50, 'text-align:right;') : ''}${some(10, 'white-space:nowrap;')}">${text(c, depth)}</div>`;
			if (depth > 2) solid++;
			if (depth > 2) return `<div id=n${id++} style="height:${1 + r(2)}px;${cleared}"></div>`;
			const mode = pick('', '', '', 'display:flow-root;', 'overflow:hidden;', right ? '' : 'display:flex;', 'display:flex;flex-direction:column;');
			const margin = r(5) ? [0, 0] : [r(3), r(4)];
			const pad = r(5) ? 0 : r(3);
			let w = c.width - (mode ? c.used : 0) - margin[0]! - margin[1]! - pad * 2;
			let extra = '';
			// A box beside floats that leave it little room goes below them.
			if (mode && c.used > 0 && w < 12) {
				w += c.used;
				extra = clear(c);
			}
			if (c.known && w > 14 && r(4) === 0) {
				w = 12 + r(Math.floor(w) - 12);
				extra += `width:${w}px;`;
			}
			const height = some(15, `height:${1 + r(6)}px;`);
			const style = `${mode}${extra.startsWith('clear') ? '' : cleared}${extra}${height}${pad ? `padding:${r(2)}px ${pad}px;` : ''}${margin.some(Boolean) ? `margin:0 ${margin[0]}px 0 ${margin[1]}px;` : ''}${some(10, 'position:relative;left:2px;top:1px;')}`;
			const n = id++;
			if (mode.includes('flex')) {
				const column = mode.includes('column');
				return `<div id=n${n} style="${style}">${Array.from({ length: 1 + r(3) }, () => `<div id=n${id++} style="${right || column ? '' : some(40, 'flex:1;')}">${r(2) ? flow(inner(c, column ? w : 12, column && c.known), depth + 1) : words(4)}</div>`).join('')}</div>`;
			}
			const child = mode ? inner(c, w) : { ...c, width: w };
			const before = solid;
			let content = flow(child, depth + 1);
			// Chrome misplaces what follows a clearing block that holds only floats (see the gaps).
			if (style.includes('clear') && solid === before) content += `<div id=n${id++} style="height:1px"></div>`;
			if (style.includes('clear') || height) solid++;
			if (!mode) Object.assign(c, { used: child.used, dropped: child.dropped || height !== '' });
			return `<div id=n${n} style="${style}">${content}</div>`;
		}).join('');
		const width = 12 + r(40);
		return ['generated', `#${seed}.${k}`, '', `<div id=root style="width:${width}px">${flow({ width, used: 0, dropped: false, known: true }, 0)}</div>`];
	});
}
