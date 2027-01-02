import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument, HTMLStyleElement } from '../dom.ts';
import { computedStyle, setStyleEnvironment, styleDocumentOf } from './style-document.ts';
import { CSSStyleSheet } from './style-sheet.ts';

function setup() {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = '<p class="note">a</p>';
	const p = document.querySelector('p')!;
	const color = (): string => computedStyle(p).getPropertyValue('color');
	const style = (css: string): HTMLStyleElement => {
		const element = document.createElement('style') as HTMLStyleElement;
		element.textContent = css;
		return element;
	};
	return { document, p, color, style };
}

describe('style elements', () => {
	it('applies a connected style element, and stops when it leaves', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		expect(element).toBeInstanceOf(HTMLStyleElement);
		expect(element.sheet).toBe(null);
		document.head!.append(element);
		expect(element.sheet).toBeInstanceOf(CSSStyleSheet);
		expect(element.sheet!.ownerNode).toBe(element);
		expect(color()).toBe('red');
		element.remove();
		expect(element.sheet).toBe(null);
		expect(color()).toBe('canvastext');
	});

	it('applies a style element inside a subtree connected later', () => {
		const { document, color } = setup();
		const wrapper = document.createElement('div');
		wrapper.innerHTML = '<section><style>p { color: red }</style></section>';
		expect(color()).toBe('canvastext');
		document.body!.append(wrapper);
		expect(color()).toBe('red');
		wrapper.remove();
		expect(color()).toBe('canvastext');
	});

	it('applies style elements parsed from markup', () => {
		const { document, color } = setup();
		document.head!.innerHTML = '<style>p { color: red }</style>';
		expect(color()).toBe('red');
	});

	it('follows changes to its text, with a new sheet each time', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		document.head!.append(element);
		const first = element.sheet;
		element.textContent = 'p { color: blue }';
		expect(color()).toBe('blue');
		expect(element.sheet).not.toBe(first);
		element.firstChild!.nodeValue = 'p { color: green }';
		expect(color()).toBe('green');
		element.append('p { color: red }');
		expect(color()).toBe('red');
		element.lastChild!.remove();
		expect(color()).toBe('green');
	});

	it('cascades in tree order, before adopted sheets', () => {
		const { document, color, style } = setup();
		const red = style('p { color: red }');
		const blue = style('p { color: blue }');
		document.head!.append(red, blue);
		expect(color()).toBe('blue');
		document.head!.insertBefore(blue, red);
		expect(color()).toBe('red');
		// Later in tree order, though added first.
		const green = style('p { color: green }');
		document.body!.append(green);
		const yellow = style('p { color: yellow }');
		document.head!.prepend(yellow);
		expect(color()).toBe('green');
		const adopted = new CSSStyleSheet();
		adopted.replaceSync('p { color: purple }');
		document.adoptedStyleSheets = [adopted];
		expect(color()).toBe('purple');
		green.textContent = 'p { color: black !important }';
		expect(color()).toBe('black');
	});

	it('keeps the sheets after one whose text changes', () => {
		const { document, color, style } = setup();
		const first = style('p { color: red }');
		const second = style('.note { color: blue }');
		document.head!.append(first, second);
		first.textContent = '.note.note { color: green }';
		expect(color()).toBe('green');
		first.textContent = 'p { color: red }';
		expect(color()).toBe('blue');
	});

	it('skips a type other than text/css', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		element.type = 'text/less';
		document.head!.append(element);
		expect(element.sheet).toBe(null);
		expect(color()).toBe('canvastext');
		const css = style('p { color: blue }');
		css.setAttribute('type', 'TEXT/CSS');
		document.head!.append(css);
		expect(color()).toBe('blue');
		// As browsers do, though HTML lists no type change.
		element.type = '';
		expect(color()).toBe('blue');
		css.type = 'text/css; charset=utf-8';
		expect(color()).toBe('red');
	});

	it('lists its sheet in document.styleSheets, in tree order', () => {
		const { document, style } = setup();
		const list = document.styleSheets;
		expect(list.length).toBe(0);
		const first = style('p {}');
		const second = style('p {}');
		document.body!.append(second);
		document.head!.append(first);
		expect(document.styleSheets).toBe(list);
		expect(list.length).toBe(2);
		expect(list[0]).toBe(first.sheet);
		expect(list.item(1)).toBe(second.sheet);
		expect([...list]).toEqual([first.sheet, second.sheet]);
		const adopted = new CSSStyleSheet();
		document.adoptedStyleSheets = [adopted];
		expect(list.length).toBe(2);
		first.remove();
		expect(list.length).toBe(1);
		expect(list[1]).toBe(undefined);
	});

	it('fires one load, after the script that changed it', async () => {
		const { document, style } = setup();
		const element = style('p { color: red }');
		const loads = vi.fn();
		element.addEventListener('load', loads);
		document.head!.append(element);
		element.textContent = 'p { color: blue }';
		expect(loads).not.toHaveBeenCalled();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(loads).toHaveBeenCalledTimes(1);
		expect(loads.mock.calls[0]![0]).toMatchObject({ bubbles: false, isTrusted: true });
	});

	it('applies only while its media attribute matches', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		element.media = '(prefers-color-scheme: dark)';
		document.head!.append(element);
		setStyleEnvironment(document, { colorScheme: 'light' });
		expect(element.sheet!.media.mediaText).toBe('(prefers-color-scheme: dark)');
		expect(color()).toBe('canvastext');
		setStyleEnvironment(document, { colorScheme: 'dark' });
		expect(color()).toBe('red');
		element.media = 'print';
		expect(color()).toBe('canvastext');
		element.sheet!.media.mediaText = 'all';
		expect(element.getAttribute('media')).toBe('all');
		expect(color()).toBe('red');
		element.media = 'x { } p';
		expect(color()).toBe('canvastext');
	});

	it('disables its sheet only while it has one', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		element.disabled = true;
		expect(element.disabled).toBe(false);
		document.head!.append(element);
		element.disabled = true;
		expect(element.disabled).toBe(true);
		expect(element.sheet!.disabled).toBe(true);
		expect(color()).toBe('canvastext');
		element.sheet!.disabled = false;
		expect(color()).toBe('red');
	});

	it('enables only the preferred style sheet set, the first titled one', () => {
		const { document, color, style } = setup();
		const untitled = style('p { cursor: pointer }');
		const empty = style('');
		empty.title = '';
		const preferred = style('p { color: green }');
		preferred.title = 'Preferred';
		const other = style('p { color: red }');
		other.title = 'Other';
		const same = style('.note { color: blue }');
		same.title = 'Preferred';
		document.head!.append(untitled, empty, preferred, other);
		expect(untitled.sheet!.title).toBe(null);
		expect(empty.sheet!.title).toBe(null);
		expect(preferred.sheet!.title).toBe('Preferred');
		expect(other.disabled).toBe(true);
		expect(preferred.disabled).toBe(false);
		expect(color()).toBe('green');
		document.head!.append(same);
		expect(color()).toBe('blue');
		// The preferred set stays chosen after its first sheet leaves.
		preferred.remove();
		same.remove();
		other.remove();
		document.head!.append(other);
		expect(other.disabled).toBe(true);
		expect(color()).toBe('canvastext');
		other.disabled = false;
		expect(color()).toBe('red');
	});

	it("can't replace an owned sheet", async () => {
		const { document, style } = setup();
		const element = style('p { color: red }');
		document.head!.append(element);
		expect(() => element.sheet!.replaceSync('p {}')).toThrow(
			expect.objectContaining({ name: 'NotAllowedError' }),
		);
		await expect(element.sheet!.replace('p {}')).rejects.toMatchObject({
			name: 'NotAllowedError',
		});
	});

	it('moves to the document it is adopted into', () => {
		const { document, style } = setup();
		const other = setup();
		const element = style('p { color: red }');
		document.head!.append(element);
		other.document.head!.append(element);
		expect(element.sheet!.ownerNode).toBe(element);
		expect(computedStyle(document.querySelector('p')!).getPropertyValue('color')).toBe(
			'canvastext',
		);
		expect(other.color()).toBe('red');
	});

	it('compiles once for the changes one script makes', () => {
		const { document, color, style } = setup();
		const element = style('p { color: red }');
		document.head!.append(element);
		expect(color()).toBe('red');
		const cascade = styleDocumentOf(document);
		const replace = vi.spyOn(cascade, 'replaceStyleSheet');
		const add = vi.spyOn(cascade, 'addStyleSheet');
		// Removes the old text node, then inserts the new one.
		element.textContent = 'p { color: blue }';
		element.textContent = 'p { color: green }';
		expect(color()).toBe('green');
		expect(replace).toHaveBeenCalledTimes(1);
		expect(add).not.toHaveBeenCalled();
	});
});

describe('constructed sheets', () => {
	it('take media and disabled from their options', () => {
		const { document, color } = setup();
		const sheet = new CSSStyleSheet({ media: 'print', disabled: false });
		sheet.replaceSync('p { color: red }');
		document.adoptedStyleSheets = [sheet];
		expect(sheet.media.length).toBe(1);
		expect(sheet.media.item(0)).toBe('print');
		expect(color()).toBe('canvastext');
		sheet.media.mediaText = '';
		expect(color()).toBe('red');
		sheet.disabled = true;
		expect(color()).toBe('canvastext');
		expect(sheet.ownerNode).toBe(null);
	});
});
