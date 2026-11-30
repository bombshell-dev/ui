import { describe, expect, it } from 'vitest';
import { connectWindow, createHTMLDocument, dispatchEvent } from './dom.ts';

describe('document host events', () => {
	it('uses one document-to-window path for capture, target, and bubbling', () => {
		const document = createHTMLDocument(() => {});
		const window = new EventTarget();
		connectWindow(document, window);
		const calls: unknown[] = [];
		for (const [target, capture] of [
			[window, true],
			[document, true],
			[document, false],
			[window, false],
		] as const) {
			target.addEventListener(
				'DOMContentLoaded',
				function (this: EventTarget, event) {
					calls.push([
						this,
						event.target,
						event.currentTarget,
						event.eventPhase,
						event.composedPath(),
					]);
				},
				capture,
			);
		}
		const event = new Event('DOMContentLoaded', { bubbles: true });
		dispatchEvent(document, { event, isTrusted: true });
		expect(calls).toEqual([
			[window, document, window, 1, [document, window]],
			[document, document, document, 2, [document, window]],
			[document, document, document, 2, [document, window]],
			[window, document, window, 3, [document, window]],
		]);
		expect(event.isTrusted).toBe(true);
		expect(event.currentTarget).toBeNull();
		expect(event.composedPath()).toEqual([]);
	});

	it('honors propagation stops and cancellation across the host boundary', () => {
		const document = createHTMLDocument(() => {});
		const window = new EventTarget();
		connectWindow(document, window);
		const calls: string[] = [];
		window.addEventListener(
			'test',
			(event) => {
				calls.push('window capture');
				event.preventDefault();
				event.stopPropagation();
			},
			{ capture: true, once: true },
		);
		document.addEventListener('test', (event) => {
			calls.push('document');
			event.stopPropagation();
		});
		window.addEventListener('test', () => calls.push('window bubble'));
		expect(document.dispatchEvent(new Event('test', { bubbles: true, cancelable: true }))).toBe(
			false,
		);
		expect(calls).toEqual(['window capture']);
		document.dispatchEvent(new Event('test', { bubbles: true }));
		expect(calls).toEqual(['window capture', 'document']);
	});

	it('keeps load on the window path while exposing its legacy document target', () => {
		const document = createHTMLDocument(() => {});
		const window = new EventTarget();
		connectWindow(document, window);
		const calls: unknown[] = [];
		document.addEventListener('load', () => calls.push('document'));
		window.addEventListener('load', (event) => {
			calls.push([event.target, event.currentTarget, event.eventPhase, event.composedPath()]);
		});
		dispatchEvent(window, { event: new Event('load'), isTrusted: true, target: document });
		expect(calls).toEqual([[document, window, 2, [window]]]);
	});

	it('only propagates descendant events to the host while connected to its document', () => {
		const document = createHTMLDocument(() => {});
		const window = new EventTarget();
		connectWindow(document, window);
		const element = document.createElement('div');
		document.body!.appendChild(element);
		let count = 0;
		window.addEventListener('test', () => count++);
		element.dispatchEvent(new Event('test', { bubbles: true }));
		element.remove();
		element.dispatchEvent(new Event('test', { bubbles: true }));
		expect(count).toBe(1);
	});
});
