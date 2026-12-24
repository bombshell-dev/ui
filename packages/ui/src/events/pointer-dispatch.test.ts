import { describe, expect, it } from 'vitest';
import { createNativeDispatch, type NativeEventDispatch } from './native-dispatch.ts';
import { createHTMLDocument, type Element, type HTMLDocument } from '../dom.ts';
import { MouseEvent, PointerEvent, UIEvent, WheelEvent } from './ui-events.ts';

const TYPES = [
	'pointerover',
	'pointerenter',
	'pointerout',
	'pointerleave',
	'pointermove',
	'pointerdown',
	'pointerup',
	'mouseover',
	'mouseenter',
	'mouseout',
	'mouseleave',
	'mousemove',
	'mousedown',
	'mouseup',
	'click',
	'auxclick',
	'wheel',
];

/** A document whose cells at x = 0, 1, 2… hit the given elements by id. */
function setup(
	html: string,
	cells: string[],
): {
	document: HTMLDocument;
	element: (id: string) => Element;
	log: string[];
	dispatch: NativeEventDispatch;
} {
	const document = createHTMLDocument(() => {});
	document.body!.innerHTML = html;
	const element = (id: string): Element => document.getElementById(id)!;
	const log: string[] = [];
	for (const type of TYPES) {
		document.addEventListener(
			type,
			(event) => {
				const target = event.target as Element;
				log.push(`${event.type}@${target.id || target.localName}`);
			},
			{ capture: true },
		);
	}
	const dispatch = createNativeDispatch(document, {
		elementFromPoint: (x) => (cells[x] ? element(cells[x]) : null),
	});
	return { document, element, log, dispatch };
}

describe('Pointer event constructors', () => {
	it('defaults every member', () => {
		const event = new PointerEvent('pointerdown');
		expect(event).toBeInstanceOf(MouseEvent);
		expect(event).toBeInstanceOf(UIEvent);
		expect(event).toMatchObject({
			view: null,
			detail: 0,
			clientX: 0,
			button: 0,
			buttons: 0,
			relatedTarget: null,
			pointerId: 0,
			width: 1,
			height: 1,
			pressure: 0,
			pointerType: '',
			isPrimary: false,
			altitudeAngle: Math.PI / 2,
		});
		expect(event.getCoalescedEvents()).toEqual([]);
	});

	it('converts init values', () => {
		const event = new MouseEvent('mousedown', {
			clientX: 3,
			clientY: 4,
			button: 65537,
			ctrlKey: true,
		});
		expect([event.x, event.y, event.pageX, event.button]).toEqual([3, 4, 3, 1]);
		expect(event.getModifierState('Control')).toBe(true);
		expect(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1 })).toMatchObject({
			deltaY: 3,
			deltaMode: WheelEvent.DOM_DELTA_LINE,
		});
	});

	it('rejects a view that is not a Window', () => {
		expect(() => new UIEvent('x', { view: 7 as never })).toThrow(TypeError);
		expect(() => new MouseEvent('x', { clientX: Number.NaN })).toThrow(TypeError);
	});
});

describe('Native pointer dispatch', () => {
	it('enters, presses and clicks in order', () => {
		const { log, dispatch, element } = setup('<div id="a"></div>', ['a']);
		const clicks: PointerEvent[] = [];
		element('a').addEventListener('click', (event) => clicks.push(event as PointerEvent));

		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });

		expect(log).toEqual([
			'pointerover@a',
			'pointerenter@html',
			'pointerenter@body',
			'pointerenter@a',
			'mouseover@a',
			'mouseenter@html',
			'mouseenter@body',
			'mouseenter@a',
			'pointerdown@a',
			'mousedown@a',
			'pointerup@a',
			'mouseup@a',
			'click@a',
		]);
		expect(clicks[0]).toBeInstanceOf(PointerEvent);
		expect(clicks[0]).toMatchObject({
			isTrusted: true,
			detail: 1,
			pointerId: 1,
			pointerType: 'mouse',
			isPrimary: true,
			buttons: 0,
		});
	});

	it('fires boundary events only below the common ancestor', () => {
		const { log, dispatch, element } = setup(
			'<div id="p"><span id="a"></span><span id="b"></span></div>',
			['a', 'b'],
		);
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		log.length = 0;
		const related: (EventTarget | null)[] = [];
		element('b').addEventListener('pointerenter', (event) =>
			related.push((event as PointerEvent).relatedTarget),
		);

		dispatch({ type: 'pointermove', x: 1, y: 0 });

		expect(log).toEqual([
			'pointerout@a',
			'pointerleave@a',
			'pointerover@b',
			'pointerenter@b',
			'mouseout@a',
			'mouseleave@a',
			'mouseover@b',
			'mouseenter@b',
			'pointermove@b',
			'mousemove@b',
		]);
		expect(related).toEqual([element('a')]);
	});

	it('targets the root element without a hit test', () => {
		const document = createHTMLDocument(() => {});
		const dispatch = createNativeDispatch(document);
		const targets: unknown[] = [];
		document.addEventListener('wheel', (event) => targets.push(event.target));
		dispatch({ type: 'wheel', x: 0, y: 0, deltaY: 1 });
		expect(targets).toEqual([document.documentElement]);
	});

	it('clicks the common ancestor of the press and release targets', () => {
		const { log, dispatch } = setup('<div id="p"><span id="a"></span><span id="b"></span></div>', [
			'a',
			'b',
		]);
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointerup', x: 1, y: 0, button: 0 });
		expect(log.at(-1)).toBe('click@p');
	});

	it('does not click when the press target was removed', () => {
		const { log, dispatch, element } = setup('<span id="a"></span>', ['a']);
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		element('a').remove();
		dispatch({ type: 'pointerup', x: 1, y: 0, button: 0 });
		expect(log).not.toContain('click@html');
	});

	it('suppresses mouse events after a cancelled pointerdown', () => {
		const { log, dispatch, element, document } = setup('<button id="a"></button>', ['a']);
		element('a').addEventListener('pointerdown', (event) => event.preventDefault());

		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointermove', x: 0, y: 0 });

		expect(log.filter((entry) => !/over|enter/.test(entry))).toEqual([
			'pointerdown@a',
			'pointermove@a',
			'pointerup@a',
			'click@a',
			'pointermove@a',
			'mousemove@a',
		]);
		// Only a cancelled mousedown keeps focus where it is.
		expect(document.activeElement).toBe(element('a'));
	});

	it('focuses the nearest focusable ancestor on mousedown', () => {
		const { dispatch, element, document } = setup(
			'<button id="b"><span id="s"></span></button><input id="i"><div id="d"></div>',
			['s', 'i', 'd'],
		);
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		expect(document.activeElement).toBe(element('b'));
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });

		element('i').addEventListener('mousedown', (event) => event.preventDefault());
		dispatch({ type: 'pointerdown', x: 1, y: 0, button: 2 });
		expect(document.activeElement).toBe(element('b'));
		dispatch({ type: 'pointerup', x: 1, y: 0, button: 2 });

		dispatch({ type: 'pointerdown', x: 2, y: 0, button: 0 });
		expect(document.activeElement).toBe(document.body);
	});

	it('sends auxclick for other buttons and moves for chorded buttons', () => {
		const { log, dispatch, element } = setup('<div id="a"></div>', ['a']);
		const buttons: [string, number, number][] = [];
		element('a').addEventListener('pointermove', (event) => {
			const pointer = event as PointerEvent;
			buttons.push([pointer.type, pointer.button, pointer.buttons]);
		});

		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 1 });
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 2 });
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 2 });
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 1 });

		expect(log.filter((entry) => !/over|enter/.test(entry))).toEqual([
			'pointerdown@a',
			'mousedown@a',
			'pointermove@a',
			'mousedown@a',
			'pointermove@a',
			'mouseup@a',
			'auxclick@a',
			'pointerup@a',
			'mouseup@a',
			'auxclick@a',
		]);
		expect(buttons).toEqual([
			['pointermove', 2, 6],
			['pointermove', 2, 4],
		]);
	});

	it('sends disabled controls pointer events but no presses or clicks', () => {
		const { log, dispatch, document } = setup(
			'<button id="b" disabled><span id="s"></span></button><fieldset disabled><input id="i"></fieldset>',
			['s', 'i'],
		);
		for (const x of [0, 1]) {
			dispatch({ type: 'pointerdown', x, y: 0, button: 0 });
			dispatch({ type: 'pointerup', x, y: 0, button: 0 });
		}
		expect(log.filter((entry) => !/over|enter|out|leave/.test(entry))).toEqual([
			'pointerdown@s',
			'pointerup@s',
			'pointerdown@i',
			'pointerup@i',
		]);
		expect(document.activeElement).toBe(document.body);
	});

	it('reports whether the default action ran', () => {
		const { dispatch, element } = setup('<div id="a"></div>', ['a']);
		element('a').addEventListener('mousedown', (event) => event.preventDefault());
		expect(dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 })).toBe(false);
		expect(dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 })).toBe(true);
		element('a').addEventListener('click', (event) => event.preventDefault());
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 0 });
		expect(dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 })).toBe(false);
	});

	it('ignores releases without a press', () => {
		const { log, dispatch } = setup('<div id="a"></div>', ['a']);
		dispatch({ type: 'pointerup', x: 0, y: 0, button: 0 });
		dispatch({ type: 'pointerdown', x: 0, y: 0, button: 9 });
		expect(log.filter((entry) => !/over|enter/.test(entry))).toEqual([]);
	});

	it('delivers wheel deltas in lines with the modifiers held', () => {
		const { dispatch, element } = setup('<div id="a"></div>', ['a']);
		const wheels: WheelEvent[] = [];
		element('a').addEventListener('wheel', (event) => wheels.push(event as WheelEvent));
		dispatch({ type: 'wheel', x: 0, y: 0, deltaY: -1, shiftKey: true });
		expect(wheels[0]).toBeInstanceOf(WheelEvent);
		expect(wheels[0]).toMatchObject({
			deltaY: -1,
			deltaMode: WheelEvent.DOM_DELTA_LINE,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
	});
});

describe(':hover', () => {
	const hovered = (document: HTMLDocument): string[] =>
		document.querySelectorAll(':hover').map((element) => element.id || element.localName);

	it('matches the element under the pointer and its ancestors', () => {
		const { document, element, dispatch } = setup(
			'<div id="outer"><span id="a"></span><span id="b"></span></div><p id="c"></p>',
			['a', 'b', 'c'],
		);
		expect(hovered(document)).toEqual([]);

		dispatch({ type: 'pointermove', x: 0, y: 0 });
		expect(hovered(document)).toEqual(['html', 'body', 'outer', 'a']);
		expect(element('outer').matches(':hover')).toBe(true);
		expect(element('b').matches(':hover')).toBe(false);

		dispatch({ type: 'pointermove', x: 1, y: 0 });
		expect(hovered(document)).toEqual(['html', 'body', 'outer', 'b']);

		dispatch({ type: 'pointermove', x: 2, y: 0 });
		expect(hovered(document)).toEqual(['html', 'body', 'c']);
		expect(document.querySelector('#outer:hover, #outer :hover')).toBeNull();
	});

	it('is set before boundary events fire', () => {
		const { document, element, dispatch } = setup('<span id="a"></span><span id="b"></span>', [
			'a',
			'b',
		]);
		const seen: string[] = [];
		document.addEventListener('pointerover', (event) => {
			seen.push(`over ${hovered(document).at(-1)}`);
			expect((event.target as Element).matches(':hover')).toBe(true);
		});
		element('a').addEventListener('pointerleave', () => {
			expect(element('a').matches(':hover')).toBe(false);
		});
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		dispatch({ type: 'pointermove', x: 1, y: 0 });
		expect(seen).toEqual(['over a', 'over b']);
	});

	it('clears a removed subtree and sets it again when it returns', () => {
		const { document, element, dispatch } = setup('<div id="outer"><span id="a"></span></div>', [
			'a',
		]);
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		const outer = element('outer');
		const a = element('a');
		outer.remove();
		expect(outer.matches(':hover')).toBe(false);
		expect(a.matches(':hover')).toBe(false);
		expect(hovered(document)).toEqual(['html', 'body']);

		document.body!.append(outer);
		expect(a.matches(':hover')).toBe(false);
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		expect(hovered(document)).toEqual(['html', 'body', 'outer', 'a']);
	});

	it('requests a render for each element whose hover changes', () => {
		const changed: string[] = [];
		const document = createHTMLDocument((nodes) => {
			for (const node of nodes) {
				changed.push((node as Element).id || (node as Element).localName);
			}
		});
		document.body!.innerHTML = '<span id="a"></span><span id="b"></span>';
		const dispatch = createNativeDispatch(document, {
			elementFromPoint: (x) => document.getElementById(x === 0 ? 'a' : 'b'),
		});
		dispatch({ type: 'pointermove', x: 0, y: 0 });
		changed.length = 0;
		dispatch({ type: 'pointermove', x: 1, y: 0 });
		expect(changed).toEqual(['a', 'b']);
		changed.length = 0;
		dispatch({ type: 'pointermove', x: 1, y: 0 });
		expect(changed).toEqual([]);
	});
});
