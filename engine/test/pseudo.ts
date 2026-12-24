// Generated content on the grid: what ::before and ::after paint, what is hit there, and that every change to them
// leaves the cells a full rebuild makes. chrome/pseudo.cases.ts compares their boxes with Chrome's.
import { State } from '../../../css/src/tree-source.ts';
import { createEngine } from './engine.ts';

const BASE = 'html, body { display: block; margin: 0 } div { display: block } ';
let failed = 0;
function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n--- got\n${JSON.stringify(got)}\n--- want\n${JSON.stringify(want)}`}`);
}

async function open(css: string, html: string, w = 20, h = 6) {
	const e = await createEngine(w, h);
	const { tree } = e.doc;
	e.doc.addStyleSheet(BASE + css);
	e.parse(`<body>${html}`);
	e.frame(0);
	const named = (id: string): number => e.doc.querySelector(0, `#${id}`);
	let ms = 0;
	return {
		e,
		tree,
		named,
		set: (id: string, name: string, value: string) =>
			tree.setAttribute(named(id), { name, namespace: null, prefix: null, localName: name, value }),
		/** A frame's grid, once a full rebuild gives the same cells. */
		next(name: string): string {
			e.frame((ms += 16));
			const grid = e.grid();
			e.x.forceRebuild();
			const left = e.frame(ms).length;
			if (left) eq(`${name}: a full rebuild changes nothing`, left, 0);
			return grid;
		},
	};
}

{
	const p = await open('#p::before { content: "<" } #p.on::before { content: "[on] " } #p:hover::after { content: "!" }', '<div id=p>text</div><div>next</div>');
	eq('content shows', p.e.grid(), '<text\nnext');
	p.set('p', 'class', 'on');
	eq('a class changes content', p.next('class'), '[on] text\nnext');
	p.tree.setState(p.named('p'), State.Hover);
	eq(':hover adds one', p.next('hover'), '[on] text!\nnext');
	p.tree.setState(p.named('p'), 0);
	p.set('p', 'class', '');
	eq('and both go', p.next('back'), '<text\nnext');
}

{
	const p = await open('#p::after { content: attr(title) " " attr(data-n, "none") }', '<div id=p title=one></div>');
	eq('attr() shows', p.e.grid(), 'one none');
	p.set('p', 'title', 'three');
	eq('a changed attribute shows', p.next('attribute'), 'three none');
	p.set('p', 'data-n', '3');
	eq('a new attribute shows', p.next('new attribute'), 'three 3');
}

{
	const p = await open('#p { color: rgb(1 2 3) } #p::before { content: "a"; background-color: rgb(9 9 9) } #p::after { content: "b"; color: rgb(4 5 6); font-weight: bold } #p.on { color: rgb(7 8 9) } #p.on::after { color: rgb(1 1 1) }', '<div id=p>x</div>');
	const cells = () => [0, 1, 2].map((x) => [p.e.x.cellFg(x, 0) & 0xffffff, p.e.x.cellBg(x, 0) & 0xffffff, p.e.x.cellAttr(x, 0) & 1]);
	eq('its own colors, the rest inherited', cells(), [[0x010203, 0x090909, 0], [0x010203, 1, 0], [0x040506, 1, 1]]);
	p.set('p', 'class', 'on');
	p.next('color');
	eq('a restyle repaints them', cells(), [[0x070809, 0x090909, 0], [0x070809, 1, 0], [0x010101, 1, 1]]);
}

{
	const p = await open('#p::before { content: "ab"; cursor: pointer } #p::after { content: ""; display: block; width: 4px; height: 1px } #q::before { content: "x"; pointer-events: none }', '<div><span id=p>c</span></div><div id=q></div>');
	eq('a hit on one is a hit on its element', [0, 2, 3].map((x) => p.e.x.hit(x, 0) === p.named('p')), [true, true, false]);
	eq('blocks too', p.e.x.hit(1, 1), p.named('p'));
	p.e.x.pointerShapes(1);
	p.e.x.pointer(0, 0);
	eq('its cursor is its own', new TextDecoder().decode(p.e.frame(20)).includes('\x1b]22;pointer'), true);
}

{
	// The box around it clips, and it is placed by an ancestor beyond that box: where it was must be painted again.
	const css = '#o { position: relative; height: 5px } #p { overflow: hidden; height: 1px } #p::after { content: "[abs]"; position: absolute; top: 3px; left: var(--x, 2px) }';
	const p = await open(css, '<div id=o><div id=p>text</div></div>');
	eq('positioned outside its element', p.e.grid(), 'text\n\n\n  [abs]');
	p.set('p', 'style', '--x: 9px');
	eq('moves', p.next('move'), 'text\n\n\n         [abs]');
	p.set('p', 'style', '--x: 0');
	eq('moves back', p.next('move back'), 'text\n\n\n[abs]');
	p.set('p', 'class', 'x');
	p.e.doc.addStyleSheet('.x::after { content: none !important }');
	eq('and goes', p.next('go'), 'text');
}

{
	const p = await open('#p::before { content: "> " } .off { display: none }', '<div id=p>x<div id=q>y</div></div>');
	p.set('p', 'class', 'off');
	eq('display: none hides it', p.next('none'), '');
	p.set('p', 'class', '');
	eq('and shows it again', p.next('shown'), '> x\ny');
	const text = p.tree.createText('new ');
	p.tree.insert(p.named('p'), text, p.tree.source.children(p.named('p'))[0]);
	eq('stays first when a node goes in', p.next('insert'), '> new x\ny');
	p.tree.setData(text, 'edited ');
	eq('and when its text changes', p.next('text'), '> edited x\ny');
	p.e.x.caret(text, 0);
	p.e.frame(500);
	eq('the caret counts from the text', p.e.x.caretAt(), 2);
}

{
	const deep = 3000;
	const p = await open('div::before { content: "a" } div::after { content: "b"; display: block }', '<div>'.repeat(deep), 10, 4);
	eq('deep trees', p.next('deep').split('\n')[0], 'a');
}
console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
