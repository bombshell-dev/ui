import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type HTMLDocument, type HTMLElement } from '../dom.ts';
import { setColorScheme } from '../window/match-media.ts';
import { createWindow, type Window } from '../window/window.ts';
import { StyleDeclaration } from './style.ts';
import { setTerminalColors } from './style-document.ts';

function setup(html: string): { window: Window; get: (id: string) => HTMLElement } {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = html;
	const window = createWindow({
		document,
		requestAnimationFrame: () => 0,
		cancelAnimationFrame: () => {},
	});
	return { window, get: (id) => document.getElementById(id) as HTMLElement };
}

describe('getComputedStyle', () => {
	it('is a read-only CSSStyleDeclaration', () => {
		const { window, get } = setup('<div id="a"></div>');
		const style = window.getComputedStyle(get('a'));
		expect(style).toBeInstanceOf(StyleDeclaration);
		expect(() => style.setProperty('color', 'red')).toThrow(
			expect.objectContaining({ name: 'NoModificationAllowedError' }),
		);
		expect(() => {
			style.color = 'red';
		}).toThrow(expect.objectContaining({ name: 'NoModificationAllowedError' }));
		expect(() => {
			style.cssText = 'color: red';
		}).toThrow(expect.objectContaining({ name: 'NoModificationAllowedError' }));
		expect(() => style.removeProperty('color')).toThrow(
			expect.objectContaining({ name: 'NoModificationAllowedError' }),
		);
		expect(style.cssText).toBe('');
		expect(style.getPropertyPriority('color')).toBe('');
	});

	it('requires an element', () => {
		const { window } = setup('');
		expect(() => window.getComputedStyle({} as never)).toThrow(TypeError);
	});

	it('lists every longhand in canonical order', () => {
		const { window, get } = setup('<div id="a"></div>');
		const style = window.getComputedStyle(get('a'));
		const names = Array.from({ length: style.length }, (_, index) => style.item(index));
		expect(names.length).toBeGreaterThan(100);
		expect(names).toContain('color');
		expect(names).not.toContain('margin');
		expect(names).not.toContain('all');
		const unprefixed = names.filter((name) => !name.startsWith('-'));
		expect(unprefixed).toEqual(unprefixed.toSorted());
		expect(names.at(-1)!.startsWith('-')).toBe(true);
		expect(style.item(style.length)).toBe('');
	});

	it('is live', () => {
		const { window, get } = setup('<div id="a" style="width: 5px"></div>');
		const element = get('a');
		const style = window.getComputedStyle(element);
		expect(style.width).toBe('5px');
		element.style.width = '7px';
		expect(style.width).toBe('7px');
		expect(style.getPropertyValue('width')).toBe('7px');
	});

	it('resolves inherited properties, custom properties, and shorthands', () => {
		const { window, get } = setup(
			'<div style="font-weight: bold; --gap: 2px"><p id="a" style="margin: 1px 2px"></p></div>',
		);
		const style = window.getComputedStyle(get('a'));
		expect(style.fontWeight).toBe('700');
		expect(style.getPropertyValue('--gap')).toBe('2px');
		expect(style.marginLeft).toBe('2px');
		expect(style.margin).toBe('1px 2px');
		expect(style.getPropertyValue('not-a-property')).toBe('');
		expect(style.getPropertyValue('--missing')).toBe('');
	});

	it('is empty for an element outside a rendered document', () => {
		const { window, get } = setup('<p id="a" style="color: red"></p>');
		const element = get('a');
		element.remove();
		const style = window.getComputedStyle(element);
		expect(style.length).toBe(0);
		expect(style.color).toBe('');
		(window.document as HTMLDocument).body!.append(element);
		expect(style.color).toBe('rgb(255, 0, 0)');

		const other = window.document.implementation.createHTMLDocument('');
		const p = other.createElement('p');
		other.body!.append(p);
		expect(window.getComputedStyle(p).color).toBe('');
	});

	describe('pseudo-elements', () => {
		it('reads a pseudo-element a rule styles', () => {
			const { window, get } = setup('<input id="a" placeholder="x" style="color: red">');
			const style = window.getComputedStyle(get('a'), '::placeholder');
			expect(style.length).toBeGreaterThan(0);
			expect(style.opacity).toBe('0.5');
			expect(window.getComputedStyle(get('a')).opacity).toBe('1');
		});

		it('gives an unstyled pseudo-element initial values and its element inherited ones', () => {
			const { window, get } = setup('<div id="a" style="position: relative; color: red"></div>');
			for (const pseudo of ['::before', ':after']) {
				const style = window.getComputedStyle(get('a'), pseudo);
				expect(style.position).toBe('static');
				expect(style.width).toBe('auto');
				expect(style.color).toBe('rgb(255, 0, 0)');
			}
		});

		it('ignores an argument without a colon and empties an unknown pseudo-element', () => {
			const { window, get } = setup('<div id="a" style="width: 3px"></div>');
			expect(window.getComputedStyle(get('a'), 'before').width).toBe('3px');
			expect(window.getComputedStyle(get('a'), '').width).toBe('3px');
			expect(window.getComputedStyle(get('a'), null).width).toBe('3px');
			for (const pseudo of ['::nope', ':hover', '::before ', '::before,::after']) {
				expect(window.getComputedStyle(get('a'), pseudo).length).toBe(0);
				expect(window.getComputedStyle(get('a'), pseudo).width).toBe('');
			}
		});
	});

	describe('colors', () => {
		it('resolves named colors and currentcolor to rgb()', () => {
			const { window, get } = setup(
				'<p id="a" style="color: green; border-color: currentcolor; text-decoration-color: red; caret-color: auto; outline-color: auto; box-shadow: 1px 1px currentcolor"></p>',
			);
			const style = window.getComputedStyle(get('a'));
			expect(style.color).toBe('rgb(0, 128, 0)');
			expect(style.borderTopColor).toBe('rgb(0, 128, 0)');
			expect(style.textDecorationColor).toBe('rgb(255, 0, 0)');
			expect(style.caretColor).toBe('rgb(0, 128, 0)');
			expect(style.outlineColor).toBe('rgb(0, 128, 0)');
			expect(style.boxShadow).toBe('rgb(0, 128, 0) 1px 1px');
			expect(style.accentColor).toBe('auto');
		});

		it('reads unreported terminal colors as stand-ins that follow the color scheme', () => {
			const { window, get } = setup(
				'<p id="a" style="background-color: canvas"></p><p id="b" style="color: -ansi-red; background-color: accentcolor"></p>',
			);
			const style = window.getComputedStyle(get('a'));
			expect(style.color).toBe('rgb(0, 0, 0)');
			expect(style.backgroundColor).toBe('rgb(255, 255, 255)');
			setColorScheme(window, 'dark');
			expect(style.color).toBe('rgb(255, 255, 255)');
			expect(style.backgroundColor).toBe('rgb(0, 0, 0)');
			const palette = window.getComputedStyle(get('b'));
			expect(palette.color).toBe('rgb(205, 0, 0)');
			expect(palette.backgroundColor).toBe('rgb(0, 205, 205)');
		});

		it('follows an element color-scheme that rules out the preferred one', () => {
			const { window, get } = setup('<p id="a" style="color-scheme: dark"></p>');
			expect(window.getComputedStyle(get('a')).color).toBe('rgb(255, 255, 255)');
		});

		it('reads reported terminal colors as css computes them', () => {
			const { window, get } = setup('<p id="a" style="background-color: -ansi-red"></p>');
			setTerminalColors(window.document, {
				foreground: { r: 200, g: 201, b: 202 },
				background: { r: 10, g: 11, b: 12 },
				palette: [undefined, { r: 250, g: 1, b: 2 }],
			});
			const style = window.getComputedStyle(get('a'));
			expect(style.color).toBe('rgb(200, 201, 202)');
			expect(style.backgroundColor).toBe('rgb(250, 1, 2)');
		});
	});
});
