import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type Element } from '../dom.ts';
import { computedRole } from './role.ts';

function roles(html: string): Record<string, string> {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = html;
	return Object.fromEntries(
		[...document.querySelectorAll('[id]')].map((element) => [
			element.id,
			computedRole(element as Element),
		]),
	);
}

describe('computedRole', () => {
	it('takes the first concrete role token, folding synonyms', () => {
		expect(
			roles(`
				<div id=fallback role="foo BUTTON link"></div>
				<div id=synonym role=presentation></div>
				<nav id=invalid role=foo></nav>
				<div id=unnamed-region role="region group"></div>`),
		).toEqual({
			fallback: 'button',
			synonym: 'none',
			invalid: 'navigation',
			'unnamed-region': 'group',
		});
	});

	it('keeps the implicit role for none on focusable elements or ones with global ARIA attributes', () => {
		expect(
			roles(`
				<button id=focusable role=none></button>
				<h1 id=labelled role=none aria-label=x></h1>
				<h1 id=invalid role=none aria-invalid=true></h1>
				<h1 id=plain role=none></h1>`),
		).toEqual({ focusable: 'button', labelled: 'heading', invalid: 'none', plain: 'none' });
	});

	it('maps MathML and SVG elements in their own namespaces', () => {
		expect(
			roles(`
				<math id=math></math>
				<svg id=svg><a id=link href="#">x</a><a id=plain-a>x</a><g id=g></g><g id=named-g aria-label=x></g><image id=image /></svg>`),
		).toEqual({
			math: 'math',
			svg: 'graphics-document',
			link: 'link',
			'plain-a': 'group',
			g: 'generic',
			'named-g': 'group',
			image: 'image',
		});
	});

	it('maps header cells by scope or by their place in the table, and cells in grids to gridcell', () => {
		expect(
			roles(`
				<table>
					<thead><tr><th id=col>a</th><th>b</th></tr></thead>
					<tbody>
						<tr><th id=row>1</th><td id=cell>2</td></tr>
						<tr><th id=rowgroup scope=rowgroup>3</th><th id=all-headers>4</th></tr>
					</tbody>
				</table>
				<table role=grid><tr><td id=gridcell>x</td></tr></table>`),
		).toEqual({
			col: 'columnheader',
			row: 'rowheader',
			cell: 'cell',
			rowgroup: 'rowheader',
			'all-headers': 'columnheader',
			gridcell: 'gridcell',
		});
	});

	it('gives the parts of a presentational table or list no role', () => {
		expect(
			roles(`
				<table role=none><tbody id=tbody><tr id=tr><td id=td>x</td></tr></tbody></table>
				<ul role=presentation><li id=li>x</li></ul>
				<div role=list><li id=aria-li>x</li></div>
				<div><li id=orphan>x</li></div>
				<table role=none><tr><td id=focusable-td tabindex=0>x</td><td id=labelled-td aria-label=x>y</td></tr></table>
				<ul role=none><li id=focusable-li tabindex=0>x</li></ul>`),
		).toEqual({
			tbody: 'none',
			tr: 'none',
			td: 'none',
			li: 'none',
			'aria-li': 'listitem',
			orphan: 'generic',
			'focusable-td': 'cell',
			'labelled-td': 'cell',
			'focusable-li': 'listitem',
		});
	});

	it('makes a text input a combobox only when its list names a datalist', () => {
		expect(
			roles(`
				<input id=with-list list=options><datalist id=options></datalist>
				<input id=missing list=nope>
				<input id=not-datalist list=d><div id=d></div>
				<input id=switch type=checkbox switch>`),
		).toEqual({
			'with-list': 'combobox',
			options: 'listbox',
			missing: 'textbox',
			'not-datalist': 'textbox',
			d: 'generic',
			switch: 'switch',
		});
	});

	it('scopes headers, footers and asides by sectioning elements and sectioning roles', () => {
		expect(
			roles(`
				<header id=banner></header>
				<article><header id=in-article></header></article>
				<div role=main><footer id=in-main></footer></div>
				<div role=navigation><aside id=in-nav></aside></div>
				<aside id=complementary></aside>`),
		).toEqual({
			banner: 'banner',
			'in-article': 'generic',
			'in-main': 'generic',
			'in-nav': 'generic',
			complementary: 'complementary',
		});
	});

	it('maps figcaption to caption', () => {
		expect(roles('<figure id=f><figcaption id=c>x</figcaption></figure>')).toEqual({
			f: 'figure',
			c: 'caption',
		});
	});

	it('has no role outside a document', () => {
		const document = createHTMLDocument(() => {});
		expect(computedRole(document.createElement('button'))).toBe('');
	});
});

describe('ARIA reflection', () => {
	it('reflects role and aria-* attributes, removing them on null or undefined', () => {
		const document = createHTMLDocument(() => {});
		const element = document.createElement('div');
		element.role = 'button';
		element.ariaLabel = 'Go';
		expect(element.getAttribute('role')).toBe('button');
		expect(element.getAttribute('aria-label')).toBe('Go');
		element.ariaLabel = null;
		element.role = undefined as unknown as null;
		expect(element.hasAttribute('aria-label')).toBe(false);
		expect(element.hasAttribute('role')).toBe(false);
		expect(element.ariaPressed).toBeNull();
	});
});
