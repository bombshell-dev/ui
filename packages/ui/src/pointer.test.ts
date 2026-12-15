import { describe, expect, it } from 'vitest';
import { createHTMLDocument, type MouseEvent } from './dom.ts';
import { createPointerDispatch } from './pointer.ts';

describe('createPointerDispatch', () => {
	it('releases every held button for a release report without a button', () => {
		const document = createHTMLDocument(() => {});
		const target = document.createElement('div');
		document.body!.append(target);
		const dispatch = createPointerDispatch(document, () => target);
		const events: string[] = [];
		for (const type of ['mouseup', 'click', 'auxclick']) {
			target.addEventListener(type, (event) => {
				const mouse = event as MouseEvent;
				events.push(`${type}:${mouse.button}/${mouse.buttons}`);
			});
		}

		dispatch({ type: 'mousedown', button: 'left', x: 0, y: 0 });
		dispatch({ type: 'mousedown', button: 'right', x: 0, y: 0 });
		dispatch({ type: 'mouseup', button: 'release', x: 0, y: 0 });

		expect(events).toEqual(['mouseup:0/2', 'click:0/2', 'mouseup:2/0', 'auxclick:2/0']);
	});

	it('targets the body outside every box', () => {
		const document = createHTMLDocument(() => {});
		const dispatch = createPointerDispatch(document, () => null);
		const targets: EventTarget[] = [];
		document.addEventListener('mousedown', (event) => targets.push(event.target!));

		dispatch({ type: 'mousedown', button: 'left', x: 5, y: 5 });

		expect(targets).toEqual([document.body]);
	});
});
