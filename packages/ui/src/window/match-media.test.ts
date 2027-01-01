import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { StyleDocument } from '@bomb.sh/css';
import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { colorSchemeOfTheme, MediaQueryListEvent, setColorScheme } from './match-media.ts';
import { createWindow, type Window } from './window.ts';

function setup(): Window {
	const document = createHTMLDocument(() => {});
	return createWindow({
		document,
		requestAnimationFrame: () => 0,
		cancelAnimationFrame: () => {},
	});
}

describe('matchMedia', () => {
	it('answers prefers-color-scheme with light until the terminal says otherwise', () => {
		const window = setup();
		expect(window.matchMedia('(prefers-color-scheme: light)').matches).toBe(true);
		expect(window.matchMedia('(prefers-color-scheme: dark)').matches).toBe(false);
		setColorScheme(window, 'dark');
		expect(window.matchMedia('(prefers-color-scheme: dark)').matches).toBe(true);
	});

	it('evaluates media query lists as the css engine does', () => {
		const window = setup();
		expect(window.matchMedia('').matches).toBe(true);
		expect(window.matchMedia('screen').matches).toBe(true);
		expect(window.matchMedia('print').matches).toBe(false);
		expect(window.matchMedia('print, (prefers-color-scheme: light)').matches).toBe(true);
		expect(window.matchMedia('not all and (prefers-color-scheme: dark)').matches).toBe(true);
		expect(window.matchMedia('(unknown-feature)').matches).toBe(false);
	});

	it('treats a query that would close the rule as not all', () => {
		const window = setup();
		const list = window.matchMedia('all { } :root { order: 1 } @media all');
		expect(list.media).toBe('not all');
		expect(list.matches).toBe(false);
	});

	it('fires change at the lists a scheme switch flips, oldest first', () => {
		const window = setup();
		const dark = window.matchMedia('(prefers-color-scheme: dark)');
		const light = window.matchMedia('(prefers-color-scheme: light)');
		const screen = window.matchMedia('screen');
		const events: [string, boolean][] = [];
		const record = (event: Event): void => {
			expect(event).toBeInstanceOf(MediaQueryListEvent);
			const { media, matches } = event as MediaQueryListEvent;
			events.push([media, matches]);
		};
		dark.addEventListener('change', record);
		// oxlint-disable-next-line unicorn/prefer-add-event-listener -- onchange is under test.
		light.onchange = record;
		screen.addListener(record);

		setColorScheme(window, 'dark');
		expect(events).toEqual([
			['(prefers-color-scheme: dark)', true],
			['(prefers-color-scheme: light)', false],
		]);
		expect(dark.matches).toBe(true);
		expect(light.matches).toBe(false);

		setColorScheme(window, 'dark');
		expect(events).toHaveLength(2);
	});

	it('requires a listener argument even when registering for change', () => {
		const list = setup().matchMedia('screen');
		expect(() => Reflect.apply(list.addEventListener, list, ['change'])).toThrow(TypeError);
		expect(() => list.addEventListener('change', null)).not.toThrow();
	});

	it('adds and removes change listeners through the legacy methods', () => {
		const window = setup();
		const list = window.matchMedia('(prefers-color-scheme: dark)');
		const listener = vi.fn();
		list.addListener(listener);
		setColorScheme(window, 'dark');
		expect(listener).toHaveBeenCalledOnce();

		list.removeListener(listener);
		setColorScheme(window, 'light');
		expect(listener).toHaveBeenCalledOnce();
	});

	it('keeps each window to its own scheme', () => {
		const one = setup();
		const two = setup();
		setColorScheme(one, 'dark');
		expect(one.matchMedia('(prefers-color-scheme: dark)').matches).toBe(true);
		expect(two.matchMedia('(prefers-color-scheme: dark)').matches).toBe(false);
	});

	it('keeps firing at a list the page dropped while it has a change listener', async () => {
		setFlagsFromString('--expose-gc');
		const gc = runInNewContext('gc') as () => void;
		const window = setup();
		const changes: boolean[] = [];
		(() => {
			window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
				changes.push((event as MediaQueryListEvent).matches);
			});
			// Without a listener, a dropped list is free to go.
			window.matchMedia('(prefers-color-scheme: dark)');
		})();
		// WeakRefs hold their targets until the current job ends.
		await new Promise((resolve) => setImmediate(resolve));
		gc();

		setColorScheme(window, 'dark');
		expect(changes).toEqual([true]);
	});

	it('compiles each query once per environment', () => {
		const window = setup();
		// The document's own style copy adds its built-in sheet once, before any query.
		window.document.querySelector('*');
		const compile = vi.spyOn(StyleDocument.prototype, 'addStyleSheet');
		try {
			for (let index = 0; index < 3; index++) {
				window.matchMedia('(prefers-color-scheme: dark)');
			}
			expect(compile).toHaveBeenCalledTimes(1);
			setColorScheme(window, 'dark');
			window.matchMedia('(prefers-color-scheme: dark)');
			expect(compile).toHaveBeenCalledTimes(2);
		} finally {
			compile.mockRestore();
		}
	});

	it('requires a query', () => {
		expect(() => (setup().matchMedia as (query?: string) => unknown)()).toThrow(TypeError);
	});
});

describe('colorSchemeOfTheme', () => {
	it('prefers the scheme the terminal names over its background', () => {
		const white = { r: 255, g: 255, b: 255 };
		expect(colorSchemeOfTheme({ scheme: 'dark', background: white })).toBe('dark');
		expect(colorSchemeOfTheme({ background: white })).toBe('light');
		expect(colorSchemeOfTheme({ background: { r: 30, g: 30, b: 46 } })).toBe('dark');
		expect(colorSchemeOfTheme({})).toBeUndefined();
	});
});
