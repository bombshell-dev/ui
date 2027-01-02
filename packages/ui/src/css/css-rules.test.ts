import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type HTMLStyleElement } from '../dom.ts';
import {
	type CSSImportRule,
	type CSSKeyframesRule,
	type CSSMediaRule,
	CSSNestedDeclarations,
	CSSRule,
	CSSStyleRule,
} from './css-rules.ts';
import { computedStyle } from './style-document.ts';
import { CSSStyleSheet } from './style-sheet.ts';

function setup() {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = '<p class="note">a</p>';
	const p = document.querySelector('p')!;
	const color = (): string => computedStyle(p).getPropertyValue('color');
	return { document, p, color };
}

describe('cssRules', () => {
	it('reads a sheet text into rules', () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			p { color: red }
			p:unknown { color: blue }
			@media (min-width: 10px) { .a { color: green } }
			@keyframes spin { from { opacity: 0 } to { opacity: 1 } }
			@foo { }
			.b { color: blue; & .c { color: red } cursor: pointer }
		`);
		const rules = [...sheet.cssRules];
		expect(rules.map((rule) => rule.constructor.name)).toEqual([
			'CSSStyleRule',
			'CSSMediaRule',
			'CSSKeyframesRule',
			'CSSStyleRule',
		]);
		const [p, media, spin, b] = rules as [
			CSSStyleRule,
			CSSMediaRule,
			CSSKeyframesRule,
			CSSStyleRule,
		];
		expect(p.type).toBe(CSSRule.STYLE_RULE);
		expect(p.selectorText).toBe('p');
		expect(p.style.getPropertyValue('color')).toBe('red');
		expect(p.cssText).toBe('p { color: red; }');
		expect(p.parentStyleSheet).toBe(sheet);
		expect(media.conditionText).toBe('(min-width: 10px)');
		expect(media.cssRules[0]!.parentRule).toBe(media);
		expect(media.cssRules[0]!.parentStyleSheet).toBe(sheet);
		expect(media.cssText).toBe('@media (min-width: 10px) {\n  .a { color: green; }\n}');
		expect(spin.name).toBe('spin');
		expect(spin.findRule('to')!.keyText).toBe('100%');
		expect(b.style.cssText).toBe('color: blue;');
		expect(b.cssRules[0]).toBeInstanceOf(CSSStyleRule);
		expect(b.cssRules[1]).toBeInstanceOf(CSSNestedDeclarations);
		expect(b.cssText).toBe('.b {\n  color: blue;\n  & .c { color: red; }\n  cursor: pointer;\n}');
		expect(sheet.cssRules).toBe(sheet.cssRules);
	});

	it('applies inserted and deleted rules', () => {
		const { document, color } = setup();
		const sheet = new CSSStyleSheet();
		document.adoptedStyleSheets = [sheet];
		expect(sheet.insertRule('p { color: red }')).toBe(0);
		expect(color()).toBe('red');
		expect(sheet.insertRule('.note { color: blue }', 1)).toBe(1);
		expect(color()).toBe('blue');
		sheet.deleteRule(1);
		expect(color()).toBe('red');
		expect(() => sheet.insertRule('p { color: red }', 5)).toThrow(
			expect.objectContaining({ name: 'IndexSizeError' }),
		);
		expect(() => sheet.insertRule('p:unknown { color: red }')).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
		expect(() => sheet.insertRule('p {} q {}')).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
		expect(() => sheet.insertRule('@import url(a.css);')).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
		expect(() => sheet.deleteRule(3)).toThrow(expect.objectContaining({ name: 'IndexSizeError' }));
	});

	it('applies changes to a rule', () => {
		const { document, color } = setup();
		const sheet = new CSSStyleSheet();
		sheet.replaceSync('@media all { div { color: red } } p { color: red }');
		document.adoptedStyleSheets = [sheet];
		const rule = sheet.cssRules[1] as CSSStyleRule;
		rule.style.color = 'green';
		expect(color()).toBe('green');
		rule.selectorText = 'div';
		expect(color()).toBe('canvastext');
		rule.selectorText = 'p:unknown';
		expect(rule.selectorText).toBe('div');
		const media = sheet.cssRules[0] as CSSMediaRule;
		media.insertRule('p { color: blue }', 1);
		expect(color()).toBe('blue');
		media.media.mediaText = 'print';
		expect(color()).toBe('canvastext');
	});

	it("keeps a style element's inserted rules until its text changes", () => {
		const { document, color } = setup();
		const style = document.createElement('style') as HTMLStyleElement;
		style.append(document.createTextNode(''));
		document.head!.append(style);
		style.sheet!.insertRule('p { color: red }', style.sheet!.cssRules.length);
		expect(color()).toBe('red');
		expect(style.textContent).toBe('');
		style.textContent = '';
		expect(style.sheet!.cssRules.length).toBe(0);
		expect(color()).toBe('canvastext');
	});

	it('keeps @import first, and drops the old rules on replaceSync', () => {
		const style = setup().document.createElement('style') as HTMLStyleElement;
		const { document } = setup();
		style.textContent = '@import url("a.css") print; p {} @import url(b.css);';
		document.head!.append(style);
		const sheet = style.sheet!;
		expect(sheet.cssRules.length).toBe(2);
		const imported = sheet.cssRules[0] as CSSImportRule;
		expect(imported.href).toBe('a.css');
		expect(() => sheet.insertRule('@import url(c.css);', 2)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		const constructed = new CSSStyleSheet();
		constructed.replaceSync('p {}');
		const old = constructed.cssRules[0]!;
		constructed.replaceSync('q {}');
		expect(old.parentStyleSheet).toBe(null);
		expect((constructed.cssRules[0] as CSSStyleRule).selectorText).toBe('q');
	});

	it('indexes @keyframes by position and keeps only valid keyframes', () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(
			'@keyframes "initial" { from { opacity: 0 } 150% { opacity: 1 } .5% { opacity: 1 } }',
		);
		const spin = sheet.cssRules[0] as CSSKeyframesRule;
		expect(spin.name).toBe('initial');
		expect(spin.length).toBe(2);
		expect(spin[1]!.keyText).toBe('0.5%');
		expect(() => {
			spin[1]!.keyText = '-5%';
		}).toThrow(expect.objectContaining({ name: 'SyntaxError' }));
		spin.appendRule('to { opacity: 1 }');
		expect(spin.cssText).toBe(
			'@keyframes "initial" {\n  0% { opacity: 0; }\n  0.5% { opacity: 1; }\n  100% { opacity: 1; }\n}',
		);
		expect(spin[2]!.parentRule).toBe(spin);
	});
});
