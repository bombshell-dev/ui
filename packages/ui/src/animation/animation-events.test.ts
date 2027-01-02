import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { CSSStyleSheet } from '../css/style-sheet.ts';
import type { Element } from '../dom.ts';
import { AnimationEvent, TransitionEvent } from './animation-event.ts';

async function setup(css: string, html: string) {
	const ui = await createTestUI({ cols: 8, rows: 2 });
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	ui.document.adoptedStyleSheets = [sheet];
	ui.document.body!.innerHTML = html;
	return ui;
}

/** Records the events of `types` that reach `target`, as `type target pseudo elapsed`. */
function record(target: EventTarget, types: string[]): string[] {
	const log: string[] = [];
	for (const type of types) {
		target.addEventListener(type, (event) => {
			const { animationName, propertyName, pseudoElement, elapsedTime } = event as AnimationEvent &
				TransitionEvent;
			const element = event.target as Element;
			log.push(
				[type, element.id, animationName ?? propertyName, pseudoElement, elapsedTime]
					.filter((part) => part !== '')
					.join(' '),
			);
		});
	}
	return log;
}

const ANIMATION = ['animationstart', 'animationiteration', 'animationend', 'animationcancel'];
const TRANSITION = ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel'];

describe('animation events', () => {
	it('fires animationstart, animationiteration and animationend, which bubble', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a { animation: blink 40ms 2 }`,
			'<div id="a">A</div>',
		);
		const log = record(ui.document, ANIMATION);
		await expect.poll(() => log.at(-1), { timeout: 2000 }).toBe('animationend a blink 0.08');
		expect(log).toEqual([
			'animationstart a blink 0',
			'animationiteration a blink 0.04',
			'animationend a blink 0.08',
		]);
	});

	it('sends AnimationEvent objects that are trusted, bubble and cannot be canceled', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a { animation: blink 20ms }`,
			'<div id="a">A</div>',
		);
		const events: Event[] = [];
		ui.document.addEventListener('animationstart', (event) => events.push(event));
		await expect.poll(() => events.length, { timeout: 2000 }).toBe(1);
		const [event] = events as [AnimationEvent];
		expect(event).toBeInstanceOf(AnimationEvent);
		expect(event.isTrusted).toBe(true);
		expect(event.bubbles).toBe(true);
		expect(event.cancelable).toBe(false);
		expect(event.pseudoElement).toBe('');
	});

	it('calls onanimationend', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a { animation: blink 20ms }`,
			'<div id="a">A</div>',
		);
		const names: string[] = [];
		const a = ui.document.getElementById('a')!;
		(a as unknown as { onanimationend: (event: AnimationEvent) => void }).onanimationend = (
			event,
		) => names.push(event.animationName);
		await expect.poll(() => names, { timeout: 2000 }).toEqual(['blink']);
	});

	it('fires animationcancel when the animation is removed', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a.on { animation: blink 10s }`,
			'<div id="a" class="on">A</div>',
		);
		const log = record(ui.document, ANIMATION);
		await expect.poll(() => log, { timeout: 2000 }).toEqual(['animationstart a blink 0']);
		ui.document.getElementById('a')!.classList.remove('on');
		await expect.poll(() => log.length, { timeout: 2000 }).toBe(2);
		expect(log[1]).toMatch(/^animationcancel a blink 0\.\d+$/);
	});

	it('fires animationcancel at an element removed from the document', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a { animation: blink 10s }`,
			'<div id="a">A</div>',
		);
		const a = ui.document.getElementById('a')!;
		const log = record(a, ANIMATION);
		await expect.poll(() => log, { timeout: 2000 }).toEqual(['animationstart a blink 0']);
		a.remove();
		await expect.poll(() => log.length, { timeout: 2000 }).toBe(2);
		expect(log[1]).toMatch(/^animationcancel a blink /);
	});

	it('names the pseudo-element whose animation it is', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a::before { content: '*'; animation: blink 20ms }`,
			'<div id="a">A</div>',
		);
		const log = record(ui.document, ['animationstart', 'animationend']);
		await expect
			.poll(() => log, { timeout: 2000 })
			.toEqual(['animationstart a blink ::before 0', 'animationend a blink ::before 0.02']);
	});

	it('fires transitionrun, transitionstart and transitionend', async () => {
		await using ui = await setup(
			`#a { color: blue; transition: color 30ms 10ms }
			#a.on { color: red }`,
			'<div id="a">A</div>',
		);
		const a = ui.document.getElementById('a')!;
		const log = record(ui.document, TRANSITION);
		await expect.poll(() => ui.terminal.screen.getLines()[0]).toMatch(/^A/);
		a.classList.add('on');
		await expect.poll(() => log.at(-1), { timeout: 2000 }).toBe('transitionend a color 0.03');
		expect(log).toEqual([
			'transitionrun a color 0',
			'transitionstart a color 0',
			'transitionend a color 0.03',
		]);
		expect(new TransitionEvent('transitionend').cancelable).toBe(false);
	});

	it('fires transitioncancel when the transition is undone', async () => {
		await using ui = await setup(
			`#a { color: blue }
			#a.on { color: red; transition: color 10s }`,
			'<div id="a">A</div>',
		);
		const a = ui.document.getElementById('a')!;
		const log = record(ui.document, TRANSITION);
		await expect.poll(() => ui.terminal.screen.getLines()[0]).toMatch(/^A/);
		a.classList.add('on');
		await expect.poll(() => log.length, { timeout: 2000 }).toBe(2);
		a.style.transition = 'none';
		a.classList.remove('on');
		await expect.poll(() => log.length, { timeout: 2000 }).toBe(3);
		expect(log[2]).toMatch(/^transitioncancel a color /);
	});

	it('sends a frame’s events before its animation frame callbacks', async () => {
		await using ui = await setup(
			`@keyframes blink { to { color: red } }
			#a { animation: blink 10s }`,
			'<div id="a">A</div>',
		);
		const order: string[] = [];
		ui.document.addEventListener('animationstart', () => order.push('animationstart'));
		await expect.poll(() => order, { timeout: 2000 }).toEqual(['animationstart']);
		order.length = 0;
		ui.document.getElementById('a')!.style.animationName = 'none';
		ui.document.addEventListener('animationcancel', () => order.push('animationcancel'));
		ui.window.requestAnimationFrame(() => {
			ui.window.requestAnimationFrame(() => order.push('frame'));
		});
		await expect.poll(() => order, { timeout: 2000 }).toEqual(['animationcancel', 'frame']);
	});

	it('constructs events from their init dictionaries', () => {
		const event = new AnimationEvent('animationend', {
			animationName: 'fade',
			elapsedTime: 1.5,
			pseudoElement: '::after',
			bubbles: true,
		});
		expect([event.animationName, event.elapsedTime, event.pseudoElement, event.bubbles]).toEqual([
			'fade',
			1.5,
			'::after',
			true,
		]);
		expect(() => new AnimationEvent('x', { elapsedTime: Number.NaN })).toThrow(TypeError);
		const transition = new TransitionEvent('transitionend');
		expect([transition.propertyName, transition.elapsedTime, transition.pseudoElement]).toEqual([
			'',
			0,
			'',
		]);
	});
});
