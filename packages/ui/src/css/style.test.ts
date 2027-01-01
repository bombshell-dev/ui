// Independent tests for our terminal style subset; upstream coverage runs through WPT.
import { describe, expect, expectTypeOf, it } from 'vitest';
import { createHTMLDocument, Document, type Element } from '../dom.ts';
import { parseStyleAttribute } from '@bomb.sh/css';
import { PROPERTY_NAMES } from './property-names.ts';
import { computedStyle } from './style-document.ts';
import { StyleDeclaration, type ColorValue } from './style.ts';

describe('inline style declarations', () => {
	// These checks cover the shared declaration and terminal notification behavior.
	it('removes a declaration and returns its old value', () => {
		const style = new StyleDeclaration();
		style.setProperty('padding-top', '2px');
		expect(style.removeProperty('padding-top')).toBe('2px');
		expect(style.paddingTop).toBe('');
		expect(style.removeProperty('padding-top')).toBe('');
	});

	it('shares declarations between camelCase, dashed aliases, and setProperty', () => {
		const style = new StyleDeclaration();
		const properties = [
			['flexDirection', 'flex-direction', 'row', 'column'],
			['paddingTop', 'padding-top', '1px', '2px'],
			['paddingRight', 'padding-right', '1px', '2px'],
			['paddingBottom', 'padding-bottom', '1px', '2px'],
			['paddingLeft', 'padding-left', '1px', '2px'],
			['borderTopWidth', 'border-top-width', '0px', '1px'],
			['borderRightWidth', 'border-right-width', '0px', '1px'],
			['borderBottomWidth', 'border-bottom-width', '0px', '1px'],
			['borderLeftWidth', 'border-left-width', '0px', '1px'],
			['borderStyle', 'border-style', 'none', 'solid'],
			['borderColor', 'border-color', 'red', 'blue'],
			['backgroundColor', 'background-color', 'red', '-ansi-bright-black'],
			['accentColor', 'accent-color', 'auto', 'accentcolor'],
			['cursor', 'cursor', 'pointer', 'text'],
			['fontWeight', 'font-weight', 'bold', '300'],
			['textDecorationLine', 'text-decoration-line', 'underline', 'none'],
			['textDecorationStyle', 'text-decoration-style', 'wavy', 'dotted'],
			['textDecorationColor', 'text-decoration-color', 'red', 'blue'],
			['textDecoration', 'text-decoration', 'underline', 'none'],
		] as const;
		for (const [camel, dashed, first, second] of properties) {
			Reflect.set(style, camel, first);
			expect(style[dashed], dashed).toBe(first);
			Reflect.set(style, dashed, second);
			expect(style[camel], camel).toBe(second);
			expect(style.getPropertyValue(dashed), dashed).toBe(second);
			style.setProperty(dashed, first);
			expect(style[camel], camel).toBe(first);
			expect(style[dashed], dashed).toBe(first);
			style.setProperty(dashed, '');
			expect(style[camel], camel).toBe('');
		}
	});

	it('accepts font-weight keywords and numbers from 1 to 1000', () => {
		const style = new StyleDeclaration();
		for (const value of ['normal', 'bold', '1', '650', '1000'] as const) {
			style.fontWeight = value;
			expect(style.fontWeight).toBe(value);
		}
		// Through setProperty, since the typed setter doesn't take most invalid values.
		for (const value of ['0', '1001', 'heavy', '-5']) {
			style.fontWeight = 'bold';
			style.setProperty('font-weight', value);
			expect(style.fontWeight, value).toBe('bold');
		}
	});

	it('parses the text-decoration shorthand into its longhands', () => {
		const style = new StyleDeclaration();
		style.textDecoration = 'red wavy underline';
		expect([
			style.textDecorationLine,
			style.textDecorationStyle,
			style.textDecorationColor,
		]).toEqual(['underline', 'wavy', 'red']);
		expect(style.textDecoration).toBe('underline wavy red');

		style.setProperty('text-decoration', 'underline rgb(0 0 255)', 'important');
		expect(style.textDecorationStyle).toBe('solid');
		expect(style.textDecorationColor).toBe('rgb(0, 0, 255)');
		expect(style.getPropertyValue('text-decoration')).toBe('underline rgb(0, 0, 255)');
		expect(style.getPropertyPriority('text-decoration')).toBe('important');

		// Invalid values change nothing, and a missing longhand leaves the shorthand empty.
		style.textDecoration = 'underline underline';
		style.textDecoration = 'wavy dotted';
		expect(style.textDecoration).toBe('underline rgb(0, 0, 255)');
		style.textDecorationStyle = '';
		expect(style.textDecoration).toBe('');
		style.textDecoration = '';
		expect(style.textDecorationLine).toBe('');
		expect(style.cssText).toBe('');

		style.cssText = 'text-decoration: dashed';
		expect(style.textDecoration).toBe('dashed');
		expect(style.textDecorationLine).toBe('none');
	});

	it('parses every text-decoration line, in any order and serialized in canonical order', () => {
		const style = new StyleDeclaration();
		style.textDecorationLine = 'line-through underline';
		expect(style.textDecorationLine).toBe('underline line-through');
		style.textDecorationLine = 'blink overline line-through underline';
		expect(style.textDecorationLine).toBe('underline overline line-through blink');

		// `none` stands alone, and each line appears at most once.
		for (const invalid of ['none underline', 'underline underline', 'under-line', '']) {
			style.textDecorationLine = 'blink';
			style.textDecorationLine = invalid as never;
			expect(style.textDecorationLine).toBe(invalid === '' ? '' : 'blink');
		}

		for (const [value, line] of [
			['underline line-through', 'underline line-through'],
			['overline underline wavy', 'underline overline'],
			['blink', 'blink'],
		] as const) {
			style.textDecoration = value;
			expect(style.textDecorationLine).toBe(line);
		}
		// The line's keywords form one component in the shorthand.
		style.textDecoration = 'overline blue underline';
		expect(style.textDecorationLine).toBe('blink');
	});

	it('accepts and ignores a thickness in the text-decoration shorthand', () => {
		const style = new StyleDeclaration();
		for (const value of [
			'underline 2px',
			'underline auto',
			'from-font underline',
			'underline 10%',
			'underline 0.1em red',
		]) {
			style.textDecoration = 'none';
			style.textDecoration = value;
			expect(style.textDecorationLine, value).toBe('underline');
		}
		expect(style.textDecorationColor).toBe('red');
		style.textDecoration = 'underline 2px 3px';
		expect(style.textDecorationLine).toBe('underline');
		expect(style.textDecorationColor).toBe('red');
	});

	it('matches currentcolor in any case for underline colors', () => {
		const style = new StyleDeclaration();
		style.textDecoration = 'underline red';
		style.textDecoration = 'underline currentcolor';
		expect(style.textDecorationColor).toBe('currentcolor');
		expect(style.textDecoration).toBe('underline');
		style.textDecorationColor = 'red';
		style.setProperty('text-decoration-color', 'CurrentColor');
		expect(style.textDecorationColor).toBe('currentcolor');
	});

	it('commits values and priorities together before notifying the terminal', () => {
		const changes: [string, string][] = [];
		const style = new StyleDeclaration(() => {
			changes.push([style.paddingTop, style.getPropertyPriority('padding-top')]);
		});
		style.setProperty('PADDING-TOP', '2px', 'IMPORTANT');
		expect(changes).toEqual([['2px', 'important']]);

		style.setProperty('padding-top', '-1px');
		style.setProperty('padding-top', ' \t\n');
		style.setProperty('padding-top', '3px', ' important ');
		style.setProperty('paddingTop', '3px');
		style.setProperty(' padding-top ', '3px');
		expect(changes).toEqual([['2px', 'important']]);
		expect(style.paddingTop).toBe('2px');
		expect(style.getPropertyPriority('padding-top')).toBe('important');

		style['padding-top'] = '2px';
		expect(changes).toEqual([
			['2px', 'important'],
			['2px', ''],
		]);
		style.setProperty('padding-top', '1px', 'important');
		style.setProperty('padding-top', '', 'invalid');
		expect(changes.at(-1)).toEqual(['', '']);
	});

	it('converts setProperty arguments and clears declarations assigned null', () => {
		const style = new StyleDeclaration();
		style.color = 'white';
		Reflect.apply(style.setProperty, style, ['color', undefined]);
		expect(style.color).toBe('white');
		style.setProperty('color', 'red', undefined);
		expect(style.color).toBe('red');
		expect(style.getPropertyPriority('color')).toBe('');
		style.setProperty('color', 'blue', null);
		expect(style.color).toBe('blue');
		style.setProperty('color', null);
		expect(style.color).toBe('');
		style.color = 'red';
		Reflect.set(style, 'color', null);
		expect(style.color).toBe('');
		Reflect.apply(style.setProperty, style, ['padding-left', { toString: () => '2px' }]);
		expect(style.paddingLeft).toBe('2px');
		expect(() => Reflect.apply(style.setProperty, style, ['padding-left'])).toThrow(TypeError);
		expect(() => Reflect.apply(style.setProperty, style, ['unknown', Symbol()])).toThrow(TypeError);
	});

	it('keeps a stable style object for each element', () => {
		const document = new Document(() => {});
		const first = document.createElement('div');
		const second = document.createElement('span');
		const style = first.style;

		expect(style).toBeDefined();
		expect(first.style).toBe(style);
		expect(second.style).not.toBe(style);

		style.color = 'green';

		expect(first.style).toBe(style);
		expect(second.style.color).toBe('');
	});

	it('reads undeclared properties as empty strings, including element defaults', () => {
		const document = createHTMLDocument(() => {});
		const documentElement = document.documentElement!;

		expect(documentElement.style.display, `${documentElement.tagName}.style.display`).toBe('');
		expect(
			documentElement.style.flexDirection,
			`${documentElement.tagName}.style.flexDirection`,
		).toBe('');
		expect(documentElement.style.gap, `${documentElement.tagName}.style.gap`).toBe('');
		expect(documentElement.style.paddingTop, `${documentElement.tagName}.style.paddingTop`).toBe(
			'',
		);
		expect(
			documentElement.style.paddingRight,
			`${documentElement.tagName}.style.paddingRight`,
		).toBe('');
		expect(
			documentElement.style.paddingBottom,
			`${documentElement.tagName}.style.paddingBottom`,
		).toBe('');
		expect(documentElement.style.paddingLeft, `${documentElement.tagName}.style.paddingLeft`).toBe(
			'',
		);
		expect(documentElement.style.borderStyle, `${documentElement.tagName}.style.borderStyle`).toBe(
			'',
		);
		expect(
			documentElement.style.borderTopWidth,
			`${documentElement.tagName}.style.borderTopWidth`,
		).toBe('');
		expect(
			documentElement.style.borderRightWidth,
			`${documentElement.tagName}.style.borderRightWidth`,
		).toBe('');
		expect(
			documentElement.style.borderBottomWidth,
			`${documentElement.tagName}.style.borderBottomWidth`,
		).toBe('');
		expect(
			documentElement.style.borderLeftWidth,
			`${documentElement.tagName}.style.borderLeftWidth`,
		).toBe('');
		expect(documentElement.style.borderColor, `${documentElement.tagName}.style.borderColor`).toBe(
			'',
		);
		expect(documentElement.style.color, `${documentElement.tagName}.style.color`).toBe('');

		const div = document.createElement('div');

		expect(div.style.display, `${div.tagName}.style.display`).toBe('');
		expect(div.style.flexDirection, `${div.tagName}.style.flexDirection`).toBe('');
		expect(div.style.gap, `${div.tagName}.style.gap`).toBe('');
		expect(div.style.paddingTop, `${div.tagName}.style.paddingTop`).toBe('');
		expect(div.style.paddingRight, `${div.tagName}.style.paddingRight`).toBe('');
		expect(div.style.paddingBottom, `${div.tagName}.style.paddingBottom`).toBe('');
		expect(div.style.paddingLeft, `${div.tagName}.style.paddingLeft`).toBe('');
		expect(div.style.borderStyle, `${div.tagName}.style.borderStyle`).toBe('');
		expect(div.style.borderTopWidth, `${div.tagName}.style.borderTopWidth`).toBe('');
		expect(div.style.borderRightWidth, `${div.tagName}.style.borderRightWidth`).toBe('');
		expect(div.style.borderBottomWidth, `${div.tagName}.style.borderBottomWidth`).toBe('');
		expect(div.style.borderLeftWidth, `${div.tagName}.style.borderLeftWidth`).toBe('');
		expect(div.style.borderColor, `${div.tagName}.style.borderColor`).toBe('');
		expect(div.style.color, `${div.tagName}.style.color`).toBe('');

		const span = document.createElement('span');

		expect(span.style.display, `${span.tagName}.style.display`).toBe('');
		expect(span.style.flexDirection, `${span.tagName}.style.flexDirection`).toBe('');
		expect(span.style.gap, `${span.tagName}.style.gap`).toBe('');
		expect(span.style.paddingTop, `${span.tagName}.style.paddingTop`).toBe('');
		expect(span.style.paddingRight, `${span.tagName}.style.paddingRight`).toBe('');
		expect(span.style.paddingBottom, `${span.tagName}.style.paddingBottom`).toBe('');
		expect(span.style.paddingLeft, `${span.tagName}.style.paddingLeft`).toBe('');
		expect(span.style.borderStyle, `${span.tagName}.style.borderStyle`).toBe('');
		expect(span.style.borderTopWidth, `${span.tagName}.style.borderTopWidth`).toBe('');
		expect(span.style.borderRightWidth, `${span.tagName}.style.borderRightWidth`).toBe('');
		expect(span.style.borderBottomWidth, `${span.tagName}.style.borderBottomWidth`).toBe('');
		expect(span.style.borderLeftWidth, `${span.tagName}.style.borderLeftWidth`).toBe('');
		expect(span.style.borderColor, `${span.tagName}.style.borderColor`).toBe('');
		expect(span.style.color, `${span.tagName}.style.color`).toBe('');
	});

	it('accepts direct display and flexDirection assignments', () => {
		const style = new Document(() => {}).createElement('div').style;

		style.display = 'inline';
		style.flexDirection = 'column';
		expect(style.display).toBe('inline');
		expect(style.flexDirection).toBe('column');

		style.display = 'flex';
		style.flexDirection = 'row';
		expect(style.display).toBe('flex');
		expect(style.flexDirection).toBe('row');
	});

	it('ignores invalid display and flexDirection values', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.display = 'inline';
		style.flexDirection = 'column';

		style.display = 'squiggly';
		style.flexDirection = 'sideways';

		expect(style.display).toBe('inline');
		expect(style.flexDirection).toBe('column');
	});

	it('accepts lengths for gap and each padding side', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.gap = '0px';
		style.paddingTop = '1px';
		style.paddingRight = '2px';
		style.paddingBottom = '3px';
		style.paddingLeft = '1.5ch';

		expect(style.gap).toBe('0px');
		expect(style.paddingTop).toBe('1px');
		expect(style.paddingRight).toBe('2px');
		expect(style.paddingBottom).toBe('3px');
		expect(style.paddingLeft).toBe('1.5ch');
		style.padding = '1lh 2ch';
		expect(style.paddingTop).toBe('1lh');
		expect(style.paddingLeft).toBe('2ch');
		expect(style.padding).toBe('1lh 2ch');
	});

	it('types every property as a string', () => {
		const style = new Document(() => {}).createElement('div').style;

		expectTypeOf(style.gap).toEqualTypeOf<string>();
		expectTypeOf(style.paddingTop).toEqualTypeOf<string>();
		expectTypeOf(style['padding-top']).toEqualTypeOf<string>();
		expectTypeOf(style.outlineOffset).toEqualTypeOf<string>();
	});

	it('preserves previous lengths after invalid assignments', () => {
		const style = new Document(() => {}).createElement('div').style;

		for (const property of [
			'gap',
			'paddingTop',
			'paddingRight',
			'paddingBottom',
			'paddingLeft',
		] as const) {
			style[property] = '2px';

			for (const value of ['-1px', '2', 'red', 'NaNpx', 2]) {
				Reflect.set(style, property, value);
				expect(style[property], `${property} after ${String(value)}`).toBe('2px');
			}
		}
	});

	it('accepts each border width and preserves other sides', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.borderTopWidth = '0px';
		style.borderRightWidth = '1px';
		style.borderBottomWidth = '0px';
		style.borderLeftWidth = '1px';

		expect(style.borderTopWidth).toBe('0px');
		expect(style.borderRightWidth).toBe('1px');
		expect(style.borderBottomWidth).toBe('0px');
		expect(style.borderLeftWidth).toBe('1px');
	});

	it('preserves previous border widths after invalid assignments', () => {
		const style = new Document(() => {}).createElement('div').style;

		for (const property of [
			'borderTopWidth',
			'borderRightWidth',
			'borderBottomWidth',
			'borderLeftWidth',
		] as const) {
			style[property] = '1px';

			for (const value of ['-1px', '50%', 'thicker', 1]) {
				Reflect.set(style, property, value);
				expect(style[property], `${property} after ${String(value)}`).toBe('1px');
			}
		}
	});

	it('supports solid and none without erasing border width or color declarations', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.borderTopWidth = '1px';
		style.borderColor = 'blue';
		const color = style.borderColor;
		style.borderStyle = 'solid';
		expect(style.borderStyle).toBe('solid');

		style.borderStyle = 'none';
		expect(style.borderStyle).toBe('none');
		expect(style.borderTopWidth).toBe('1px');
		expect(style.borderColor).toBe(color);

		Reflect.set(style, 'borderStyle', 'squiggly');
		expect(style.borderStyle).toBe('none');

		style.borderStyle = 'dashed';
		style.borderBottomWidth = 'thin';
		expect(style.borderStyle).toBe('dashed');
		expect(style.borderBottomWidth).toBe('thin');
	});

	it('takes underline and line-through together in the line longhand and the shorthand', () => {
		const style = new Document(() => {}).createElement('span').style;
		style.textDecorationLine = 'line-through underline';
		expect(style.textDecorationLine).toBe('underline line-through');
		Reflect.set(style, 'textDecorationLine', 'underline underline');
		expect(style.textDecorationLine).toBe('underline line-through');
		Reflect.set(style, 'textDecorationLine', 'none underline');
		expect(style.textDecorationLine).toBe('underline line-through');

		style.textDecoration = 'wavy underline line-through red';
		expect(style.textDecorationLine).toBe('underline line-through');
		expect(style.textDecorationStyle).toBe('wavy');
		expect(style.textDecoration).toBe('underline line-through wavy red');
		style.textDecoration = 'line-through';
		expect(style.textDecoration).toBe('line-through');

		// The line's keywords sit together, as one component of the shorthand.
		style.textDecoration = 'underline red line-through';
		expect(style.textDecoration).toBe('line-through');
	});

	it.each(['rgb(0 205 0)', 'rgba(0, 205, 0, 0.5)', '#00cd00', 'green', 'hsl(120 100% 40%)'])(
		'accepts %s for text and border colors',
		(value) => {
			const style = new Document(() => {}).createElement('span').style;
			const color = value as ColorValue;
			style.color = color;
			style.borderColor = color;

			// Valid declarations may serialize into a normalized CSS color string.
			expect(style.color).toEqual(expect.any(String));
			expect(style.color).not.toBe('');
			expect(style.borderColor).toEqual(expect.any(String));
			expect(style.borderColor).not.toBe('');
		},
	);

	it('accepts currentColor as an explicit border color declaration', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.borderColor = 'currentColor';

		expect(style.borderColor.toLowerCase()).toBe('currentcolor');
		expect(style.color).toBe('');
	});

	it('accepts terminal system colors in any case for text and border colors', () => {
		const style = new Document(() => {}).createElement('span').style;
		style.color = '-ansi-cyan';
		style.borderColor = 'CanvasText';

		expect(style.color).toBe('-ansi-cyan');
		expect(style.borderColor).toBe('canvastext');

		Reflect.set(style, 'color', '-ansi-pink');
		expect(style.color).toBe('-ansi-cyan');
	});

	it('preserves previous color declarations after invalid assignments', () => {
		const style = new Document(() => {}).createElement('span').style;
		style.color = 'green';
		style.borderColor = 'blue';

		for (const property of ['color', 'borderColor'] as const) {
			const previous = style[property];

			for (const value of ['not-a-color', '#xyz', 'rgb(0 205)', 42]) {
				Reflect.set(style, property, value);
				expect(style[property], `${property} after ${String(value)}`).toBe(previous);
			}
		}
	});

	it('removes inline declarations when assigned an empty string', () => {
		const style = new Document(() => {}).createElement('div').style;
		style.display = 'inline';
		style.flexDirection = 'column';
		style.gap = '1px';
		style.paddingLeft = '2px';
		style.borderStyle = 'solid';
		style.borderLeftWidth = '1px';
		style.borderColor = 'blue';
		style.color = 'green';

		for (const property of [
			'display',
			'flexDirection',
			'gap',
			'paddingLeft',
			'borderStyle',
			'borderLeftWidth',
			'borderColor',
			'color',
		] as const) {
			style[property] = '';
			expect(style[property], property).toBe('');
		}
	});
});

describe('string styles', () => {
	const createDiv = (): Element => new Document(() => {}).createElement('div');

	it('reads back the declarations assigned to cssText', () => {
		const style = createDiv().style;
		style.cssText = 'color: red; padding-top: 2px; display: flex';

		expect(style.color).toBe('red');
		expect(style.paddingTop).toBe('2px');
		expect(style.display).toBe('flex');
		expect(style.cssText).toBe('color: red; padding-top: 2px; display: flex;');

		style.cssText = 'gap:1px';
		expect(style.color).toBe('');
		expect(style.cssText).toBe('gap: 1px;');

		style.cssText = '';
		expect(style.cssText).toBe('');
		expect(style.gap).toBe('');
	});

	it("keeps declarations ui doesn't lay out when script sets another property", () => {
		const style = createDiv().style;
		style.cssText = 'outline: 1px solid blue; margin-left: 2ch';
		style.color = 'red';

		expect(style.cssText).toBe('outline: blue solid 1px; margin-left: 2ch; color: red;');
		expect(style.outlineWidth).toBe('1px');
		expect(style.getPropertyValue('margin-left')).toBe('2ch');
	});

	it('expands, reads and removes shorthands through their longhands', () => {
		const style = createDiv().style;
		style.padding = '1lh 2ch';
		expect(style.length).toBe(4);
		expect(Array.from({ length: style.length }, (_, i) => style.item(i))).toEqual([
			'padding-top',
			'padding-right',
			'padding-bottom',
			'padding-left',
		]);
		expect(style.item(4)).toBe('');

		style.paddingLeft = '3ch';
		expect(style.padding).toBe('1lh 2ch 1lh 3ch');
		style.setProperty('padding-top', '0px', 'important');
		// Longhands of different priorities can't share one shorthand.
		expect(style.padding).toBe('');
		expect(style.getPropertyPriority('padding')).toBe('');
		expect(style.getPropertyPriority('padding-top')).toBe('important');

		expect(style.removeProperty('padding-right')).toBe('2ch');
		expect(style.padding).toBe('');
		style.removeProperty('padding');
		expect(style.length).toBe(0);
	});

	it('takes custom properties, keeping the case of their names', () => {
		const style = createDiv().style;
		style.setProperty('--Accent', '-ansi-cyan');
		style.setProperty('color', 'var(--Accent)');

		expect(style.getPropertyValue('--Accent')).toBe('-ansi-cyan');
		expect(style.getPropertyValue('--accent')).toBe('');
		expect(style.color).toBe('var(--Accent)');
		expect(style.cssText).toBe('--Accent: -ansi-cyan; color: var(--Accent);');
	});

	it('puts a property it sets after the declarations already there', () => {
		const style = createDiv().style;
		style.cssText = 'padding-left: 1px; padding-inline-start: 2px';
		style.paddingLeft = '5px';
		expect(style.cssText).toBe('padding-inline-start: 2px; padding-left: 5px;');

		// A longhand of a shorthand written with var() keeps the shorthand's value for the others.
		const document = new Document(() => {});
		const div = document.createElement('div');
		div.setAttribute('style', '--g: 2px; gap: var(--g); display: flex');
		div.style.rowGap = '1px';
		document.appendChild(div);
		expect(div.getAttribute('style')).toBe('--g: 2px; gap: var(--g); display: flex; row-gap: 1px;');
		expect(computedStyle(div).getPropertyValue('column-gap')).toBe('2px');
		expect(computedStyle(div).getPropertyValue('row-gap')).toBe('1px');
	});

	it('rejects a value that would declare another property', () => {
		const style = createDiv().style;
		style.color = 'red';
		for (const value of ['blue; display: none', 'blue } div { color: green', 'blue !important']) {
			style.setProperty('color', value);
			expect(style.cssText, value).toBe('color: red;');
		}
		style.setProperty('content', '"a; b"');
		expect(style.getPropertyValue('content')).toBe('"a; b"');
	});

	it('names every property css parses under its dashed and camel-cased names', () => {
		const style = createDiv().style;
		for (const name of PROPERTY_NAMES) {
			expect(parseStyleAttribute(`${name}: initial`).length, name).toBeGreaterThan(0);
			expect(name in style, name).toBe(true);
		}
		style.webkitTextSecurity = 'disc';
		expect(style.WebkitTextSecurity).toBe('disc');
		expect(style['-webkit-text-security']).toBe('disc');
		expect('notAProperty' in style).toBe(false);
	});

	it('round-trips !important declarations', () => {
		const style = createDiv().style;
		style.cssText = 'color: red ! IMPORTANT; gap: 1px';

		expect(style.getPropertyPriority('color')).toBe('important');
		expect(style.getPropertyPriority('gap')).toBe('');
		expect(style.cssText).toBe('color: red !important; gap: 1px;');
	});

	it('serializes declarations set through properties in insertion order', () => {
		const style = createDiv().style;
		style.paddingLeft = '1px';
		style.setProperty('border-color', 'blue', 'important');
		style.flexDirection = 'column';

		expect(style.cssText).toBe(
			'padding-left: 1px; border-color: blue !important; flex-direction: column;',
		);
	});

	it('ignores unknown properties, invalid values, and malformed declarations', () => {
		const style = createDiv().style;
		style.cssText =
			'unknown: 1; color: not-a-color; padding-top: -1px; nonsense; : red; gap: 3px; ;';

		expect(style.cssText).toBe('gap: 3px;');
	});

	it('notifies once per cssText assignment', () => {
		let changes = 0;
		const style = new StyleDeclaration(() => changes++);
		style.cssText = 'color: red; gap: 1px; display: flex';
		expect(changes).toBe(1);
	});

	it('applies the style attribute to the element style', () => {
		const div = createDiv();
		div.setAttribute('style', 'color: red; gap: 2px');
		expect(div.style.color).toBe('red');
		expect(div.style.gap).toBe('2px');

		div.setAttribute('style', 'padding-top: 1px');
		expect(div.style.color).toBe('');
		expect(div.style.paddingTop).toBe('1px');
	});

	it('applies the style attribute when it is set on an attached Attr', () => {
		const div = createDiv();
		div.setAttribute('style', 'color: red');
		div.getAttributeNode('style')!.value = 'color: blue';
		expect(div.style.color).toBe('blue');

		const attr = div.ownerDocument.createAttribute('style');
		attr.value = 'gap: 4px';
		div.setAttributeNode(attr);
		expect(div.style.color).toBe('');
		expect(div.style.gap).toBe('4px');
	});

	it('does not change the style of an element when a detached style Attr changes', () => {
		const div = createDiv();
		div.setAttribute('style', 'color: red');
		const attr = div.removeAttributeNode(div.getAttributeNode('style')!);
		attr.value = 'color: blue';
		expect(div.style.color).toBe('');
	});

	it('clears the style when the style attribute is removed', () => {
		const div = createDiv();
		div.setAttribute('style', 'color: red');
		div.removeAttribute('style');
		expect(div.style.color).toBe('');

		div.setAttribute('style', 'color: red');
		expect(div.toggleAttribute('style')).toBe(false);
		expect(div.style.color).toBe('');
	});

	it('writes element.style back to the style attribute, and clears it when the attribute goes', () => {
		const div = createDiv();
		div.style.color = 'red';
		div.style.setProperty('padding', '1px 2px');
		expect(div.getAttribute('style')).toBe('color: red; padding: 1px 2px;');
		expect(div.toggleAttribute('style')).toBe(false);
		expect(div.style.color).toBe('');
		expect(div.toggleAttribute('style')).toBe(true);
		expect(div.getAttribute('style')).toBe('');
		div.setAttribute('style', 'color:blue');
		// The attribute keeps its text as written until script changes the style.
		expect(div.getAttribute('style')).toBe('color:blue');
		expect(div.style.color).toBe('blue');
	});

	it('ignores namespaced style attributes', () => {
		const div = createDiv();
		div.style.color = 'red';
		div.setAttributeNS('http://example.com', 'style', 'color: blue');
		expect(div.style.color).toBe('red');
		div.removeAttributeNS('http://example.com', 'style');
		expect(div.style.color).toBe('red');
	});
});
