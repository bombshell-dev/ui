import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type Element, type HTMLElement } from '../dom.ts';
import { CustomStateSet, getUserAgentStates } from './element-state.ts';

describe('CustomStateSet', () => {
	const setup = (): { set: CustomStateSet; changes: Element[][] } => {
		const changes: Element[][] = [];
		const document = createHTMLDocument((nodes) => changes.push([...nodes] as Element[]));
		const element = document.createElement('div');
		changes.length = 0;
		return { set: new CustomStateSet(element), changes };
	};

	it('behaves like a set of strings', () => {
		const { set } = setup();
		expect(set.add('checked')).toBe(set);
		set.add('open');
		expect(set.size).toBe(2);
		expect(set.has('checked')).toBe(true);
		expect([...set]).toEqual(['checked', 'open']);
		expect([...set.keys()]).toEqual(['checked', 'open']);
		expect([...set.entries()]).toEqual([
			['checked', 'checked'],
			['open', 'open'],
		]);
		const seen: string[] = [];
		set.forEach((value, key, target) => {
			expect(target).toBe(set);
			seen.push(`${key}=${value}`);
		});
		expect(seen).toEqual(['checked=checked', 'open=open']);
		expect(set.delete('checked')).toBe(true);
		expect(set.delete('checked')).toBe(false);
		set.clear();
		expect(set.size).toBe(0);
		expect(Object.prototype.toString.call(set)).toBe('[object CustomStateSet]');
	});

	it('notifies only when the set changes', () => {
		const { set, changes } = setup();
		set.add('a');
		set.add('a');
		set.delete('b');
		set.delete('a');
		set.clear();
		expect(changes).toHaveLength(2);
	});
});

describe('User agent states', () => {
	it('tracks focus in the same set as hover', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = '<button id="a"></button><button id="b"></button>';
		const a = document.getElementById('a') as HTMLElement;
		const b = document.getElementById('b') as HTMLElement;
		a.focus();
		expect(getUserAgentStates(a).has('focus')).toBe(true);
		expect(a.matches(':focus')).toBe(true);
		b.focus();
		expect(getUserAgentStates(a).has('focus')).toBe(false);
		expect(getUserAgentStates(b).has('focus')).toBe(true);
		b.remove();
		expect(getUserAgentStates(b).has('focus')).toBe(false);
		expect(document.querySelector(':focus')).toBeNull();
	});
});
