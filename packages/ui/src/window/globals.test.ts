import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { Element, HTMLIFrameElement } from '../dom.ts';
import { Window } from './window.ts';

const scope = globalThis as Record<string, unknown>;

describe('createUI window', () => {
	it('is the document default view', async () => {
		await using ui = await createTestUI();
		expect(ui.window).toBeInstanceOf(Window);
		expect(ui.document.defaultView).toBe(ui.window);
		expect(ui.window.document).toBe(ui.document);
	});

	it('runs animation frames in the render loop', async () => {
		await using ui = await createTestUI();
		const timestamp = await new Promise<number>((resolve) =>
			ui.window.requestAnimationFrame(resolve),
		);
		expect(typeof timestamp).toBe('number');
	});

	it('exposes interface objects', async () => {
		await using ui = await createTestUI();
		const window = ui.window as unknown as Record<string, unknown>;
		expect(window.Element).toBe(Element);
		expect(window.HTMLIFrameElement).toBe(HTMLIFrameElement);
		expect('ParentNode' in window).toBe(false);
		expect(Object.keys(ui.window)).not.toContain('Element');
	});
});

describe('applyShims', () => {
	it('points the globals at a window until disposed', async () => {
		await using ui = await createTestUI();
		expect('document' in scope).toBe(false);
		{
			using _ = ui.applyShims(globalThis);
			expect(scope.window).toBe(ui.window);
			expect(scope.document).toBe(ui.document);
			expect(scope.Element).toBe(Element);
			expect(scope.customElements).toBe(ui.window.customElements);
			expect((scope.customElements as { get(name: string): unknown }).get('x-tag')).toBeUndefined();
			const timestamp = await new Promise<number>((resolve) =>
				(scope.requestAnimationFrame as (callback: (time: number) => void) => number)(resolve),
			);
			expect(typeof timestamp).toBe('number');
		}
		expect('window' in scope).toBe(false);
		expect('document' in scope).toBe(false);
		expect('Element' in scope).toBe(false);
		expect('requestAnimationFrame' in scope).toBe(false);
		expect('customElements' in scope).toBe(false);
	});

	it('applies to any target, such as a vm context', async () => {
		await using ui = await createTestUI();
		const original = Symbol('original Element');
		const target: Record<string, unknown> = { Element: original };
		{
			using _ = ui.applyShims(target);
			expect(target.document).toBe(ui.document);
			expect(target.Element).toBe(Element);
			expect('ParentNode' in target).toBe(false);
			expect('document' in scope).toBe(false);
		}
		expect(target.Element).toBe(original);
		expect(Object.getOwnPropertyNames(target)).toEqual(['Element']);
	});

	it('restores globals that were already defined', async () => {
		await using ui = await createTestUI();
		const before = { marker: true };
		scope.window = before;
		try {
			{
				using _ = ui.applyShims(globalThis);
				expect(scope.window).toBe(ui.window);
			}
			expect(scope.window).toBe(before);
		} finally {
			delete scope.window;
		}
	});

	it('nests, with the inner window winning until it is disposed', async () => {
		await using outer = await createTestUI();
		await using inner = await createTestUI();
		using _ = outer.applyShims(globalThis);
		{
			using __ = inner.applyShims(globalThis);
			expect(scope.document).toBe(inner.document);
		}
		expect(scope.document).toBe(outer.document);
	});

	it('keeps the newest remaining window when shims are disposed out of order', async () => {
		await using first = await createTestUI();
		await using second = await createTestUI();
		const target: Record<string, unknown> = {};
		const a = first.applyShims(target);
		const b = second.applyShims(target);
		a[Symbol.dispose]();
		expect(target.document).toBe(second.document);
		expect(target.window).toBe(second.window);
		b[Symbol.dispose]();
		expect(Object.keys(target)).toEqual([]);
	});

	it('ignores a second dispose', async () => {
		await using first = await createTestUI();
		await using second = await createTestUI();
		const target: Record<string, unknown> = {};
		const a = first.applyShims(target);
		a[Symbol.dispose]();
		using _ = second.applyShims(target);
		a[Symbol.dispose]();
		expect(target.document).toBe(second.document);
	});

	it('exposes the event interfaces', async () => {
		await using ui = await createTestUI();
		const window = ui.window as unknown as Record<string, unknown>;
		expect(window.Event).toBe(Event);
		expect(window.EventTarget).toBe(EventTarget);
		expect('DOMEventTarget' in window).toBe(false);
		expect(ui.window).toBeInstanceOf(EventTarget);
		expect(ui.document).toBeInstanceOf(EventTarget);
		expect(ui.window.matchMedia('screen')).toBeInstanceOf(EventTarget);
		expect(window.CustomEvent).toBe(CustomEvent);
		const target: Record<string, unknown> = {};
		using _ = ui.applyShims(target);
		expect(new (target.Event as typeof Event)('x')).toBeInstanceOf(Event);
	});
});
