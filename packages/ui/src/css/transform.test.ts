import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { computedStyle, updateStyles } from './style-document.ts';
import { CSSStyleSheet } from './style-sheet.ts';
import { linearTransform, type Linear, turnGlyph, turnText } from './transform.ts';

/** The linear transform css computes for an element with `declarations`. */
function transformOf(declarations: string): Linear | undefined {
	const document = createHTMLDocument(() => {});
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(`div { ${declarations} }`);
	document.adoptedStyleSheets = [sheet];
	document.body!.innerHTML = '<div></div>';
	updateStyles(document);
	return linearTransform(computedStyle(document.querySelector('div')!));
}

const turned = (declarations: string, glyph: string): string | undefined => {
	const matrix = transformOf(declarations);
	return matrix && turnGlyph(glyph, matrix);
};

describe('linearTransform', () => {
	it('is undefined for no transform, or one that only moves the box', () => {
		expect(transformOf('')).toBeUndefined();
		expect(transformOf('transform: none')).toBeUndefined();
		expect(transformOf('transform: translate(3px, 2em)')).toBeUndefined();
		expect(transformOf('translate: 10px 5px')).toBeUndefined();
		expect(transformOf('transform: rotate(360deg)')).toBeUndefined();
	});

	it('reads rotate() in any angle unit, and the rotate property', () => {
		for (const declarations of [
			'transform: rotate(90deg)',
			'transform: rotate(0.25turn)',
			'transform: rotateZ(100grad)',
			`transform: rotate(${Math.PI / 2}rad)`,
			'rotate: 90deg',
			'rotate: z 90deg',
			'rotate: 0 0 1 90deg',
		]) {
			expect(turned(declarations, '↑'), declarations).toBe('→');
		}
	});

	it('composes translate, rotate, scale and transform in that order', () => {
		expect(turned('rotate: 45deg; transform: rotate(45deg)', '↑')).toBe('→');
		expect(turned('scale: -1 1; transform: rotate(90deg)', '↑')).toBe('←');
		expect(turned('transform: translate(4px) rotate(180deg) translate(2px)', '↑')).toBe('↓');
	});

	it('flips with a negative scale, matrix() or a half turn about x or y', () => {
		expect(turned('transform: scaleX(-1)', '◐')).toBe('◑');
		expect(turned('transform: scale(1, -1)', '▲')).toBe('▼');
		expect(turned('transform: rotateY(180deg)', '→')).toBe('←');
		expect(turned('transform: rotateX(180deg)', '◓')).toBe('◒');
		expect(turned('transform: matrix(0, 1, -1, 0, 0, 0)', '↑')).toBe('→');
	});

	it('turns past translations and perspective, whatever their lengths', () => {
		expect(transformOf('transform: rotate(90deg) translate(50%)')).toBeDefined();
		expect(transformOf('transform: perspective(10px) rotate(90deg)')).toBeDefined();
	});
});

describe('turnGlyph', () => {
	const quarter: Linear = [0, 1, -1, 0];

	it('turns each ringed glyph a quarter turn clockwise', () => {
		const rings = ['◐◓◑◒', '◴◷◶◵', '◜◝◞◟', '◧⬒◨⬓', '◰◳◲◱', '◤◥◢◣', '▲▶▼◀', '△▷▽◁', '▴▸▾◂', '▵▹▿◃'];
		for (const ring of rings) {
			const glyphs = [...ring];
			for (const [index, glyph] of glyphs.entries()) {
				expect(turnGlyph(glyph, quarter), glyph).toBe(glyphs[(index + 1) % glyphs.length]);
			}
		}
		expect([...'↑↗→↘↓↙←↖'].map((glyph) => turnGlyph(glyph, quarter)).join('')).toBe('→↘↓↙←↖↑↗');
		expect([...'|/-\\'].map((glyph) => turnGlyph(glyph, quarter)).join('')).toBe('-\\|/');
	});

	it('snaps to the nearest glyph its ring has', () => {
		const at = (degrees: number): Linear => {
			const radians = (degrees * Math.PI) / 180;
			return [Math.cos(radians), Math.sin(radians), -Math.sin(radians), Math.cos(radians)];
		};
		expect(turnGlyph('◐', at(44))).toBe('◐');
		expect(turnGlyph('◐', at(46))).toBe('◓');
		expect(turnGlyph('◐', at(-46))).toBe('◒');
		expect(turnGlyph('↑', at(30))).toBe('↗');
		expect(turnGlyph('■', at(45))).toBe('◆');
		expect(turnGlyph('+', at(45))).toBe('×');
		expect(turnGlyph('│', at(135))).toBe('╲');
	});

	it('has nothing for a glyph with no ring, or a transform that flattens it', () => {
		expect(turnGlyph('A', quarter)).toBeUndefined();
		expect(turnGlyph('↑', [1, 0, 0, 0])).toBeUndefined();
	});

	it('turns text that is one glyph with space around it, and nothing else', () => {
		expect(turnText(' ◐ ', quarter)).toBe(' ◓ ');
		expect(turnText('◐◐', quarter)).toBe('◐◐');
		expect(turnText('loading', quarter)).toBe('loading');
	});
});
