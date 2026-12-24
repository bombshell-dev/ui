import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from '../../dom.ts';

describe('className and classList', () => {
	it('reflects class as className', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.className = 'task done';
		expect(div.getAttributeNS(null, 'class')).toBe('task done');
		expect(div.matches('.done')).toBe(true);
	});

	it('edits the class attribute through classList', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.classList.add('task', 'done');
		expect(div.className).toBe('task done');
		expect(div.classList.toggle('done')).toBe(false);
		expect([...div.classList]).toEqual(['task']);
		expect(div.classList[0]).toBe('task');
	});
});
