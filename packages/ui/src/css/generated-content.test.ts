import { text, type Op } from '@bomb.sh/tty';
import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { Layout } from './layout.ts';
import { CSSStyleSheet } from './style-sheet.ts';

function setUp(
	css: string,
	html: string,
): { document: ReturnType<typeof createHTMLDocument>; ops: () => Op[] } {
	const document = createHTMLDocument(() => {});
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	document.adoptedStyleSheets = [sheet];
	document.body!.innerHTML = html;
	return { document, ops: (): Op[] => [...new Layout(document.body!).layout()] };
}

const texts = (ops: Op[]): string[] =>
	ops.flatMap((op) => ('content' in op && typeof op.content === 'string' ? [op.content] : []));

const opened = (ops: Op[]): string[] =>
	ops.flatMap((op) => ('id' in op && typeof op.id === 'string' ? [op.id] : []));

describe('::before and ::after', () => {
	it('draws their content as text around the element’s own', () => {
		const { ops } = setUp(`p::before { content: '> ' } p::after { content: ' <' }`, '<p>hi</p>');
		expect(texts(ops())).toEqual(['> ', 'hi', ' <']);
	});

	it('draws nothing without content, with content none or normal, or display none', () => {
		const { ops } = setUp(
			`#a::before { color: red } #b::before { content: none } #c::before { content: normal }
			#d::before { content: 'x'; display: none } #e::after { content: '' }`,
			'<p id=a>a</p><p id=b>b</p><p id=c>c</p><p id=d>d</p><p id=e>e</p>',
		);
		expect(texts(ops())).toEqual(['a', 'b', 'c', 'd', 'e']);
	});

	it('draws strings joined, up to the alternative text', () => {
		const { ops } = setUp(`p::before { content: '★' ' ' / 'star' }`, '<p>hi</p>');
		expect(texts(ops())).toEqual(['★ ', 'hi']);
	});

	it('paints an inline one in its own color, inside the element’s box', () => {
		const { ops } = setUp(`p::before { content: '*'; color: rgb(255 0 0) }`, '<p>hi</p>');
		expect(ops()).toContainEqual(text('*', { color: 'rgb(255, 0, 0)' }));
	});

	it('opens a box for one that is not inline', () => {
		const { ops } = setUp(
			`p::before { content: '◐'; display: inline-block; padding-right: 8px }`,
			'<p>hi</p>',
		);
		const ids = opened(ops());
		const p = ids.find((id) => id.startsWith('P:'))!;
		expect(ids).toContain(`${p} ::before`);
	});

	it('adds their content to an inline element’s text', () => {
		const { ops } = setUp(
			`.b::before { content: '[' } .b::after { content: ']' } .i::before { content: '~' }`,
			'<p><span class=b>x<span class=i>y</span></span></p>',
		);
		expect(texts(ops())).toEqual(['[x~y]']);
	});

	it('draws none for a form control, which paints its own parts', () => {
		const { ops } = setUp(`input::before { content: 'x'; display: inline-block }`, '<input>');
		expect(opened(ops()).some((id) => id.endsWith('::before'))).toBe(false);
	});

	it('draws a new content after the rule changes', () => {
		const { document, ops } = setUp(
			`p::before { content: 'a' } p.on::before { content: 'b' }`,
			'<p>x</p>',
		);
		const layout = new Layout(document.body!);
		expect(texts([...layout.layout()])).toEqual(['a', 'x']);
		document.querySelector('p')!.classList.add('on');
		expect(texts(ops())).toEqual(['b', 'x']);
	});
});

describe('turned glyphs', () => {
	it('turns a generated glyph by the box’s transform', () => {
		const { ops } = setUp(
			`p::before { content: '◐'; display: inline-block; transform: rotate(90deg) }`,
			'<p>hi</p>',
		);
		expect(texts(ops())).toEqual(['◓', 'hi']);
	});

	it('turns an element whose text is one glyph', () => {
		const { ops } = setUp(`i { display: block; rotate: 180deg }`, '<i> ▲ </i>');
		expect(texts(ops())).toEqual([' ▼ ']);
	});

	it('turns nothing inline, as CSS transforms skip inline boxes', () => {
		const { ops } = setUp(
			`p::before { content: '◐'; transform: rotate(90deg) } span { transform: rotate(90deg) }`,
			'<p>x<span>↑</span></p>',
		);
		expect(texts(ops())).toEqual(['◐', 'x', '↑']);
	});

	it('turns no text that is more than one glyph, or mixed with boxes', () => {
		const { ops } = setUp(
			`div { transform: rotate(90deg) }`,
			'<div id=a>↑↑</div><div id=b>↑<div>x</div></div>',
		);
		expect(texts(ops())).toEqual(['↑↑', '↑', 'x']);
	});
});
