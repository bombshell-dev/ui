import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { CSSStyleSheet } from '../css/style-sheet.ts';
import type { Element, HTMLElement } from '../dom.ts';
import type { Animation, CSSAnimation, CSSTransition, KeyframeEffect } from './web-animations.ts';

const red = { r: 255, g: 0, b: 0 };
const blue = { r: 0, g: 0, b: 255 };

async function setup(html: string, css = '') {
	const ui = await createTestUI({ cols: 8, rows: 2 });
	if (css) {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		ui.document.adoptedStyleSheets = [sheet];
	}
	ui.document.body!.innerHTML = html;
	await expect.poll(() => ui.terminal.screen.getLines()[0]).toMatch(/\S/);
	return ui;
}

type Animatable = Element & {
	animate(keyframes: unknown, options?: unknown): Animation;
	getAnimations(options?: { subtree?: boolean }): Animation[];
};

describe('Element.animate()', () => {
	beforeEach(() => {
		vi.stubEnv('COLORTERM', 'truecolor');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('paints the keyframes, then settles finished and fires finish', async () => {
		await using ui = await setup('<span id="a" style="color: rgb(0 0 255)">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const animation = a.animate([{ color: 'rgb(255 0 0)' }, { color: 'rgb(255 0 0)' }], {
			duration: 100,
		});
		expect(animation.playState).toBe('running');
		expect(animation.pending).toBe(true);
		await animation.ready;
		expect(animation.pending).toBe(false);
		await expect.poll(() => ui.terminal.getCell(0, 0).fg).toEqual(red);
		const finished = vi.fn();
		animation.addEventListener('finish', finished);
		await expect(animation.finished).resolves.toBe(animation);
		expect(animation.playState).toBe('finished');
		await expect.poll(() => finished.mock.calls.length).toBe(1);
		const event = finished.mock.calls[0]![0] as Event & { currentTime: number };
		expect(event.currentTime).toBe(100);
		await expect.poll(() => ui.terminal.getCell(0, 0).fg).toEqual(blue);
	});

	it('takes a duration for options, and a property-indexed keyframe', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const animation = a.animate({ color: ['red', 'blue'], marginLeft: '2px' }, 1000);
		const effect = animation.effect as KeyframeEffect;
		expect(effect.target).toBe(a);
		expect(effect.getTiming()).toMatchObject({ duration: 1000, fill: 'auto', easing: 'linear' });
		expect(effect.getKeyframes()).toEqual([
			{ offset: null, computedOffset: 0, easing: 'linear', composite: 'auto', color: 'red' },
			{
				offset: null,
				computedOffset: 1,
				easing: 'linear',
				composite: 'auto',
				color: 'blue',
				marginLeft: '2px',
			},
		]);
		animation.cancel();
	});

	it('keeps shorthands as given, drops invalid values and ignores unanimatable properties', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const animation = a.animate(
			[{ margin: '1px  2px', left: 'bogus', animationName: 'x', '--custom': ' 3 ' }, {}],
			100,
		);
		expect((animation.effect as KeyframeEffect).getKeyframes()[0]).toEqual({
			offset: null,
			computedOffset: 0,
			easing: 'linear',
			composite: 'auto',
			margin: '1px 2px',
			'--custom': '3',
		});
		animation.cancel();
	});

	it('throws as WebIDL and Web Animations say', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		expect(() => a.animate([{ offset: 0.6 }, { offset: 0.4 }])).toThrow(TypeError);
		expect(() => a.animate({ easing: 'bogus' })).toThrow(TypeError);
		expect(() => a.animate([], { duration: -1 })).toThrow(TypeError);
		expect(() => a.animate([], { fill: 'sideways' })).toThrow(TypeError);
		expect(() => a.animate([], { pseudoElement: '::nope' })).toThrow(
			expect.objectContaining({ name: 'SyntaxError' }),
		);
		const legacy = a.animate([], { pseudoElement: ':before' });
		expect((legacy.effect as KeyframeEffect).pseudoElement).toBe('::before');
		legacy.cancel();
	});

	it('cancels: rejects finished, fires cancel, and restores the style', async () => {
		await using ui = await setup('<span id="a" style="color: rgb(0 0 255)">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const animation = a.animate({ color: 'rgb(255 0 0)' }, { duration: 10_000, fill: 'forwards' });
		await animation.ready;
		const finished = animation.finished;
		const canceled = vi.fn();
		animation.oncancel = canceled as never;
		animation.cancel();
		await expect(finished).rejects.toMatchObject({ name: 'AbortError' });
		expect(animation.finished).not.toBe(finished);
		expect(animation.playState).toBe('idle');
		await expect.poll(() => canceled.mock.calls.length).toBe(1);
		expect((canceled.mock.calls[0]![0] as { currentTime: unknown }).currentTime).toBeNull();
		await expect.poll(() => ui.terminal.getCell(0, 0).fg).toEqual(blue);
	});

	it('pauses, seeks and finishes on request', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const animation = a.animate({ color: ['red', 'blue'] }, 1000);
		animation.pause();
		await animation.ready;
		expect(animation.playState).toBe('paused');
		animation.currentTime = 500;
		expect(animation.currentTime).toBe(500);
		expect((animation.effect as KeyframeEffect).getComputedTiming()).toMatchObject({
			progress: 0.5,
			localTime: 500,
			duration: 1000,
			fill: 'none',
		});
		animation.finish();
		expect(animation.playState).toBe('finished');
		await expect(animation.finished).resolves.toBe(animation);
	});

	it('lists its own and CSS animations and transitions in getAnimations()', async () => {
		await using ui = await setup(
			'<div id="p"><span id="a">A</span></div>',
			`@keyframes spin { to { color: red } }
			#a { animation: spin 10s; transition: background-color 10s }
			#a.on { background-color: red }`,
		);
		const a = ui.document.getElementById('a') as unknown as Animatable;
		const p = ui.document.getElementById('p') as unknown as Animatable;
		a.classList.add('on');
		const script = a.animate({ color: 'blue' }, 1000);
		const list = a.getAnimations();
		expect(list.map((animation: Animation) => animation.constructor.name)).toEqual([
			'CSSTransition',
			'CSSAnimation',
			'Animation',
		]);
		expect((list[0] as CSSTransition).transitionProperty).toBe('background-color');
		expect((list[1] as CSSAnimation).animationName).toBe('spin');
		expect(list[2]).toBe(script);
		// The same objects each time.
		expect(a.getAnimations()).toEqual(list);
		expect(p.getAnimations()).toEqual([]);
		expect(p.getAnimations({ subtree: true })).toEqual(list);
		expect((ui.document as unknown as { getAnimations(): Animation[] }).getAnimations()).toEqual(
			list,
		);
	});

	it('has the document timeline follow the frames', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const timeline = (ui.document as unknown as { timeline: { currentTime: number | null } })
			.timeline;
		const times: number[] = [];
		await new Promise<void>((resolve) => {
			ui.window.requestAnimationFrame((time) => {
				times.push(time, timeline.currentTime!);
				resolve();
			});
		});
		expect(times[1]).toBe(times[0]);
	});

	it('commits styles to the style attribute', async () => {
		await using ui = await setup('<span id="a">A</span>');
		const a = ui.document.getElementById('a') as unknown as Animatable & HTMLElement;
		const animation = a.animate({ color: 'rgb(255 0 0)' }, { duration: 100, fill: 'forwards' });
		await animation.finished;
		animation.commitStyles();
		animation.cancel();
		expect(a.getAttribute('style')).toBe('color: rgb(255, 0, 0);');
	});
});
