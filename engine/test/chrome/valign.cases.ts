// vertical-align of atomic boxes.
import { generated as atoms } from './atoms.cases.ts';
import type { Case } from './case.ts';

const ib = 'i{display:inline-block}';
export const cases: Case[] = [
	...['top', 'bottom', 'middle', 'baseline', '1px', '-1px'].map((v): Case => ['vertical-align', v, `${ib}i{width:2px;height:3px}#b{height:6px;vertical-align:baseline}#a{vertical-align:${v}}`, '<div id=p><span id=s>x</span><i id=a></i><i id=b></i></div>']),
	['vertical-align', 'tall top and bottom boxes', `${ib}i{width:2px}#a{height:5px;vertical-align:top}#b{height:7px;vertical-align:bottom}`, '<div id=p><span id=s>x</span><i id=a></i><i id=b></i></div>'],
	['vertical-align', 'taller top box wins over a bottom box', `${ib}i{width:2px}#a{height:7px;vertical-align:top}#b{height:5px;vertical-align:bottom}`, '<div id=p><span id=s>x</span><i id=a></i><i id=b></i></div>'],
	['vertical-align', 'middle of a box with text', `${ib}i{width:2px}#a{vertical-align:middle;padding:2px 0}#b{height:8px}`, '<div id=p><span id=s>x</span><i id=a>y</i><i id=b></i></div>'],
	['inline-block', 'trailing space takes no width', ib, '<div id=p><i id=a>abcd </i> <span id=t>ef</span></div>'],
	['inline-block', 'preserved trailing space takes width', `${ib}i{white-space:pre}`, '<div id=p><i id=a>abcd </i><span id=t>ef</span></div>'],
	['inline-flex', 'baseline of a clipped item stays inside it', `#a{display:inline-flex}#b{width:3px;height:1px;overflow:hidden}${ib}`, '<div id=p><span id=a><span id=b><i id=c>abc abc</i></span></span> <span id=t>ef</span></div>'],
];

export const generated = (count: number, seed = 1): Case[] => atoms(count, seed, true);
