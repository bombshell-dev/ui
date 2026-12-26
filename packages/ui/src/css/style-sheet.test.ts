import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { computedStyle } from './style-document.ts';
import { CSSStyleSheet } from './style-sheet.ts';

function setup() {
	const notified: number[] = [];
	const document = createHTMLDocument(() => notified.push(1));
	document.body!.innerHTML = '<p class="note">a</p>';
	const p = document.querySelector('p')!;
	const color = () => computedStyle(p).getPropertyValue('color');
	return { document, p, color, notified };
}

describe('adoptedStyleSheets', () => {
	it('applies adopted sheets in order, after the built-in sheet and before inline styles', () => {
		const { document, p, color } = setup();
		const first = new CSSStyleSheet();
		first.replaceSync('.note { color: red; cursor: pointer }');
		const second = new CSSStyleSheet();
		second.replaceSync('p { color: blue }');
		document.adoptedStyleSheets = [first, second];
		expect(color()).toBe('red');
		document.adoptedStyleSheets = [second, first];
		expect(color()).toBe('red');
		document.adoptedStyleSheets = [first];
		expect(color()).toBe('red');
		document.adoptedStyleSheets = [];
		expect(color()).toBe('canvastext');
		document.adoptedStyleSheets = [second];
		p.style.color = 'green';
		expect(color()).toBe('green');
	});

	it('follows replaceSync and replace in every adopting document', async () => {
		const { document, color } = setup();
		const other = setup();
		const sheet = new CSSStyleSheet();
		document.adoptedStyleSheets = [sheet];
		other.document.adoptedStyleSheets = [sheet];
		sheet.replaceSync('p { color: red }');
		expect(color()).toBe('red');
		expect(other.color()).toBe('red');
		await expect(sheet.replace('p { color: blue }')).resolves.toBe(sheet);
		expect(color()).toBe('blue');
		expect(other.color()).toBe('blue');
	});

	it('writes changes made in place through, as an observable array', () => {
		const { document, color } = setup();
		const sheet = new CSSStyleSheet();
		sheet.replaceSync('p { color: red }');
		document.adoptedStyleSheets.push(sheet);
		expect(color()).toBe('red');
		document.adoptedStyleSheets.pop();
		expect(color()).toBe('canvastext');
		expect(() => document.adoptedStyleSheets.push({} as CSSStyleSheet)).toThrow(TypeError);
		expect(() => {
			document.adoptedStyleSheets = [{} as CSSStyleSheet];
		}).toThrow(TypeError);
	});

	it('stops restyling a document once it drops the sheet', () => {
		const { document, color, notified } = setup();
		const sheet = new CSSStyleSheet();
		document.adoptedStyleSheets = [sheet];
		document.adoptedStyleSheets = [];
		const before = notified.length;
		sheet.replaceSync('p { color: red }');
		expect(color()).toBe('canvastext');
		expect(notified.length).toBe(before);
	});

	it('asks for a frame when sheets change', () => {
		const { document, notified } = setup();
		const sheet = new CSSStyleSheet();
		const before = notified.length;
		document.adoptedStyleSheets = [sheet];
		sheet.replaceSync('p { color: red }');
		expect(notified.length).toBe(before + 2);
	});
});
