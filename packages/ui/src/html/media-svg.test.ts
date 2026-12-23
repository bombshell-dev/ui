import { describe, expect, it } from 'vitest';
import { Layout } from '../css/layout.ts';
import {
	createHTMLDocument,
	HTMLAudioElement,
	HTMLMediaElement,
	HTMLVideoElement,
	SVGElement,
} from '../dom.ts';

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

	it('iterates attributes live', () => {
		const document = createHTMLDocument(() => {});
		const element = document.createElement('div');
		element.setAttribute('a', '1');
		const seen: string[] = [];
		for (const attr of element.attributes) {
			seen.push(attr.name);
			if (attr.name === 'a') element.setAttribute('b', '2');
		}
		expect(seen).toEqual(['a', 'b']);
	});

	it('lays out no SVG text', () => {
		const document = createHTMLDocument(() => {});
		const button = document.createElement('button');
		document.body!.append(button);
		button.innerHTML = '<svg><title>Close icon</title></svg>Close';
		const ops = JSON.stringify([...new Layout(document.body!).layout()]);
		expect(ops).toContain('Close');
		expect(ops).not.toContain('Close icon');
	});
});
