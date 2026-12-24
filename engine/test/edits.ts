// Pages that once kept something stale: after each edit to an element's style, the page must match a fresh layout of it.
import { createEngine, type Engine } from './engine.ts';
import { base, H, W } from './chrome/case.ts';

type Edit = [id: string, style: string];
type Page = [name: string, css: string, html: string, ...edits: Edit[]];

const pages: Page[] = [
	['a size measured before an edit, wanted after the next', '#p{display:flex;width:60px;height:20px}#q{display:flex;gap:3px;padding:0 1px}#r{margin:0 1px}#s{width:26px}#c{border:1px solid}#t{min-width:17px;padding:1px}',
		'<div id=p><div id=q><div id=r></div><div id=b style="width:40px"></div><div id=s></div></div><div id=c><div id=d style=""></div></div><div id=t></div></div>',
		['b', ''], ['d', 'padding:1px 2px']],
	['the baseline of a grid item that max-height cuts short', '#p{display:grid;grid-template-columns:min-content 1fr;align-items:baseline}#q{max-height:5px;display:grid;grid-template-columns:min-content auto;gap:1px;align-content:center}#r{grid-row:4/2}',
		'<div id=p><div id=a style=""></div><div id=q><div id=r>abcde abcde abcd</div>abcd abc</div></div>', ['a', 'grid-row:auto/span 1']],
	['the baseline of a grid item with rows in fractions', '#p{display:grid;grid-template-columns:auto fit-content(11px);align-items:baseline}#q{max-height:1px;display:grid;grid-template-rows:minmax(5%,3fr) 2fr}',
		'<div id=p><div id=q><div></div>abcdefg</div><div id=a style=""></div></div>', ['a', 'align-self:baseline']],
	['a column whose text runs on past its box', '#p{columns:2}#q{height:5px}#r{break-before:column}#s{column-span:all}',
		`<div id=p><div id=q>${'abcdefg abcdef '.repeat(12)}<div id=r>abcdef</div></div><div id=s></div><div id=a style="">abcdef</div></div>`, ['a', 'height:2px']],
	['a positioned pseudo-element whose element moved', '#p{display:flex}#q::before{content:"abc";position:absolute}',
		'<div id=a style=""></div><div id=p><div id=b style=""></div><div id=q></div></div>', ['b', 'width:16px'], ['a', 'height:0px'], ['a', 'height:1px']],
	['a table in a cell that starts at a fraction of a cell', 'table{border-spacing:0}td{padding:0;vertical-align:baseline}#t{width:40px;table-layout:fixed;padding:1px 2px}#a{width:10%}',
		'<table id=t><td id=a></td><td id=c colspan=3 rowspan=2><table id=u><td id=b style="height:2px" colspan=4></td></table></td></table>', ['b', '']],
	['the painted area of a box with an absolute box deeper inside', '#n0{height:9px}#n11{display:flex;flex-direction:column-reverse}#n16{position:absolute;height:10px;align-self:flex-end}#n26{height:8px}#n30{height:10px}',
		'<div id=root><div id=n0></div><div id=n11><div id=n12><div id=n14 style="position:sticky"><div id=n15><div id=n16>ab</div></div></div></div><div id=n26></div><div id=n30></div></div></div>', ['n14', 'display:flex;position:sticky']],
];

async function open(css: string, html: string): Promise<Engine> {
	const e = await createEngine(W, H, undefined, [1, 1]);
	e.doc.addStyleSheet(base([1, 1]) + css);
	e.parse(`<!doctype html><body>${html}`);
	e.frame(0);
	return e;
}

function elements({ x }: Engine): number[] {
	const out: number[] = [];
	const walk = (n: number) => {
		for (let c = x.nodeFirst(n); c > 0; c = x.nodeNext(c)) {
			if (x.nodeKind(c) === 2) out.push(c);
			walk(c);
		}
	};
	walk(0);
	return out;
}

const look = (e: Engine) => [...elements(e).map((n) => [e.x.boxX(n), e.x.boxY(n), e.x.boxW(n), e.x.boxH(n)].join()), e.grid()];

let bad = 0;
for (const [name, css, html, ...edits] of pages) {
	const e = await open(css, html);
	let now = html;
	for (const [step, [id, style]] of edits.entries()) {
		// Every element that an edit names has a style attribute, right after its id.
		const at = new RegExp(`(id=${id} style=)"[^"]*"`);
		const tags = [...html.matchAll(/<(\w+)[^>]*>/g)].map((m) => m[0]);
		const n = elements(e).filter((el) => e.x.nodeAttrCount(el) > 0)[tags.filter((t) => / \w+=/.test(t)).findIndex((t) => t.includes(`id=${id} `))]!;
		e.doc.tree.setAttribute(n, { name: 'style', namespace: null, prefix: null, localName: 'style', value: style });
		e.frame((step + 1) * 16);
		now = now.replace(at, `$1"${style}"`);
		const [a, b] = [look(e), look(await open(css, now))];
		const diff = a.findIndex((v, i) => v !== b[i]);
		const wild = a.slice(0, -1).some((v) => /Infinity/.test(v));
		if (diff < 0 && !wild) continue;
		bad++;
		console.log(`FAIL ${name}, edit ${step + 1}: ${wild ? 'a box is nowhere' : `updated ${a[diff]} fresh ${b[diff]}`}`);
		break;
	}
}
console.log(bad ? `edits: ${bad} of ${pages.length} failed` : `edits: ok (${pages.length} pages)`);
process.exit(bad ? 1 : 0);
