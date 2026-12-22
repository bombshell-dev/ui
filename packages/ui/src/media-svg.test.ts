import { describe, expect, it } from 'vitest';
import {
	createHTMLDocument,
	HTMLAudioElement,
	HTMLMediaElement,
	HTMLVideoElement,
	SVGElement,
} from './dom.ts';

describe('interfaces frameworks test for', () => {
	it('creates SVG and media elements with their interfaces', () => {
		const document = createHTMLDocument(() => {});
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		expect(svg).toBeInstanceOf(SVGElement);
		const audio = document.createElement('audio');
		expect(audio).toBeInstanceOf(HTMLAudioElement);
		expect(audio).toBeInstanceOf(HTMLMediaElement);
		expect(document.createElement('video')).toBeInstanceOf(HTMLVideoElement);
	});

	it('iterates attributes', () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.setAttribute('id', 'a');
		div.setAttribute('class', 'b');
		expect([...div.attributes].map((attr) => attr.name)).toEqual(['id', 'class']);
	});
});
