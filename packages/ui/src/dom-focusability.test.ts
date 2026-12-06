import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type HTMLDocument, type HTMLElement, type Node } from './dom.ts';

interface AppendOptions {
	attributes?: Record<string, string>;
	parent?: HTMLElement;
}

function setup(): {
	document: HTMLDocument;
	changed: Set<Node>;
	append: (tag: string, options?: AppendOptions) => HTMLElement;
} {
	const changed = new Set<Node>();
	const document = createHTMLDocument((nodes) => {
		for (const node of nodes) changed.add(node);
	});
	const append = (
		tag: string,
		{ attributes = {}, parent = document.body! }: AppendOptions = {},
	): HTMLElement => {
		const element = document.createElement(tag) as HTMLElement;
		for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
		parent.appendChild(element);
		return element;
	};
	return { document, changed, append };
}

describe('HTML focusability', () => {
	it.each([
		['', -1, false],
		[' \t', -1, false],
		['Infinity', -1, false],
		['+', -1, false],
		['2147483648', -1, false],
		['\u00a00', -1, false],
		['1suffix', 1, true],
		[' \t-1suffix', -1, true],
		['+2', 2, true],
		['0x10', 0, true],
		['-2147483648', -2147483648, true],
	] as const)('uses HTML integer parsing for tabindex=%j', (value, tabIndex, focusable) => {
		const { document, append } = setup();
		const target = append('div', { attributes: { tabindex: value } });
		expect(target.tabIndex).toBe(tabIndex);
		target.focus();
		expect(document.activeElement).toBe(focusable ? target : document.body);
	});

	it('preserves native focusability when tabindex is invalid', () => {
		const { document, append } = setup();
		const button = append('button', { attributes: { tabindex: 'invalid' } });
		expect(button.tabIndex).toBe(0);
		button.focus();
		expect(document.activeElement).toBe(button);
	});

	it.each(['div', 'a'])('recognizes empty and case-insensitive editable states on %s', (tag) => {
		for (const value of ['', 'true', 'TrUe', 'plaintext-only', 'PLAINTEXT-ONLY']) {
			const { document, append } = setup();
			const target = append(tag, { attributes: { contenteditable: value } });
			target.focus();
			expect(document.activeElement, value).toBe(target);
		}
	});

	it('focuses editing hosts rather than inherited or nested editable descendants', () => {
		const { document, append } = setup();
		const sentinel = append('button');
		const outer = append('div', { attributes: { contenteditable: 'true' } });
		const inherited = append('span', { parent: outer });
		const nested = append('div', { attributes: { contenteditable: 'true' }, parent: outer });
		const disabledEditing = append('div', {
			attributes: { contenteditable: 'FaLsE' },
			parent: outer,
		});
		const innerHost = append('div', {
			attributes: { contenteditable: '' },
			parent: disabledEditing,
		});
		for (const [target, focusable] of [
			[outer, true],
			[inherited, false],
			[nested, false],
			[disabledEditing, false],
			[innerHost, true],
		] as const) {
			sentinel.focus();
			target.focus();
			expect(document.activeElement).toBe(focusable ? target : sentinel);
		}
		nested.tabIndex = -1;
		nested.focus();
		expect(document.activeElement).toBe(nested);
	});

	it.each([null, '0', '-1'])(
		'forwards from an inert editable label with tabindex=%j',
		(tabindex) => {
			const { document, append } = setup();
			const input = append('input', { attributes: { id: 'control' } });
			const label = append('label', { attributes: { for: 'control', contenteditable: '' } });
			if (tabindex !== null) label.setAttribute('tabindex', tabindex);
			label.focus();
			expect(document.activeElement).toBe(label);
			label.blur();
			label.inert = true;
			label.focus();
			expect(document.activeElement).toBe(input);
		},
	);

	it.each(['hidden', 'HIDDEN', 'HiDdEn'])('rejects input type=%s even with tabindex', (type) => {
		const { document, append } = setup();
		const target = append('input', { attributes: { type, tabindex: '0' } });
		target.focus();
		expect(document.activeElement).toBe(document.body);
	});

	it('uses the first summary child even after another element and updates after removal', () => {
		const { document, append } = setup();
		const details = append('details');
		append('div', { parent: details });
		const first = append('summary', { parent: details });
		const second = append('summary', { parent: details });
		expect(first.tabIndex).toBe(0);
		expect(second.tabIndex).toBe(-1);
		first.focus();
		second.focus();
		expect(document.activeElement).toBe(first);
		second.tabIndex = -1;
		second.focus();
		expect(document.activeElement).toBe(second);
		second.removeAttribute('tabindex');
		details.removeChild(first);
		expect(first.tabIndex).toBe(-1);
		expect(second.tabIndex).toBe(0);
	});

	it('exempts the first legend and non-controls from a disabled fieldset', () => {
		const { document, append } = setup();
		const sentinel = append('button');
		const fieldset = append('fieldset', { attributes: { disabled: '' } });
		append('div', { parent: fieldset });
		const firstLegend = append('legend', { parent: fieldset });
		const secondLegend = append('legend', { parent: fieldset });
		const firstInput = append('input', { parent: firstLegend });
		const secondInput = append('input', { parent: secondLegend });
		const outsideInput = append('input', { parent: fieldset });
		const link = append('a', { attributes: { href: '' }, parent: fieldset });
		const span = append('span', { attributes: { tabindex: '0' }, parent: fieldset });
		for (const [target, focusable] of [
			[firstInput, true],
			[secondInput, false],
			[outsideInput, false],
			[link, true],
			[span, true],
		] as const) {
			sentinel.focus();
			target.focus();
			expect(document.activeElement).toBe(focusable ? target : sentinel);
		}
	});

	it('checks outer disabled fieldsets even inside an inner first legend', () => {
		const { document, append } = setup();
		const outer = append('fieldset', { attributes: { disabled: '' } });
		const outerLegend = append('legend', { parent: outer });
		const inner = append('fieldset', { attributes: { disabled: '' }, parent: outer });
		const innerLegend = append('legend', { parent: inner });
		const input = append('input', { parent: innerLegend });
		input.focus();
		expect(document.activeElement).toBe(document.body);
		outerLegend.appendChild(inner);
		input.focus();
		expect(document.activeElement).toBe(input);
		input.setAttribute('disabled', '');
		input.blur();
		input.focus();
		expect(document.activeElement).toBe(document.body);
	});

	it('allows a disabled fieldset itself to focus with tabindex', () => {
		const { document, append } = setup();
		const fieldset = append('fieldset', { attributes: { disabled: '', tabindex: '0' } });
		const input = append('input', { parent: fieldset });
		fieldset.focus();
		expect(document.activeElement).toBe(fieldset);
		input.focus();
		expect(document.activeElement).toBe(fieldset);
	});
});

describe('focus changes during event dispatch', () => {
	it.each(['blur', 'focusout'])(
		'preserves focus redirected by %s and notifies both elements',
		(type) => {
			const { document, append, changed } = setup();
			const previous = append('input');
			const intended = append('input');
			const redirected = append('input');
			const events: string[] = [];
			previous.addEventListener(type, () => redirected.focus());
			intended.addEventListener('focus', () => events.push('intended focus'));
			intended.addEventListener('focusin', () => events.push('intended focusin'));
			redirected.addEventListener('focusin', () => events.push('redirected focusin'));
			previous.focus();
			changed.clear();
			intended.focus();
			expect(document.activeElement).toBe(redirected);
			expect(events).toEqual(['redirected focusin']);
			expect(changed.has(previous)).toBe(true);
			expect(changed.has(redirected)).toBe(true);
		},
	);

	it('suppresses a stale focusin when a focus handler redirects focus', () => {
		const { document, append, changed } = setup();
		const previous = append('input');
		const intended = append('input');
		const redirected = append('input');
		const focusins: HTMLElement[] = [];
		intended.addEventListener('focus', () => redirected.focus());
		for (const element of [intended, redirected]) {
			element.addEventListener('focusin', () => focusins.push(element));
		}
		previous.focus();
		changed.clear();
		intended.focus();
		expect(document.activeElement).toBe(redirected);
		expect(focusins).toEqual([redirected]);
		for (const element of [previous, intended, redirected]) expect(changed.has(element)).toBe(true);
	});

	it.each(['remove', 'disable'])('does not focus a target invalidated by blur: %s', (action) => {
		const { document, append, changed } = setup();
		const previous = append('input');
		const intended = append('input');
		const events: string[] = [];
		previous.addEventListener('blur', () => {
			if (action === 'remove') document.body!.removeChild(intended);
			else intended.setAttribute('disabled', '');
		});
		intended.addEventListener('focus', () => events.push('focus'));
		intended.addEventListener('focusin', () => events.push('focusin'));
		previous.focus();
		changed.clear();
		intended.focus();
		expect(document.activeElement).toBe(document.body);
		expect(events).toEqual([]);
		expect(changed.has(previous)).toBe(true);
	});
});
