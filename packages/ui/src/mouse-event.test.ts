import { describe, expect, it } from 'vitest';
import { MouseEvent, PointerEvent, WheelEvent } from './dom.ts';

describe('MouseEvent', () => {
	it('defaults every field and aliases x/y and pageX/pageY to client coordinates', () => {
		const event = new MouseEvent('click', { clientX: 3, clientY: 4 });
		expect([event.x, event.y, event.pageX, event.pageY]).toEqual([3, 4, 3, 4]);
		expect([event.screenX, event.button, event.buttons, event.detail]).toEqual([0, 0, 0, 0]);
		expect(event.relatedTarget).toBeNull();
		expect(event.getModifierState('Shift')).toBe(false);
	});

	it('converts button to a short and buttons to an unsigned short', () => {
		const event = new MouseEvent('mousedown', { button: 65535, buttons: -1, shiftKey: true });
		expect([event.button, event.buttons]).toEqual([-1, 65535]);
		expect(event.getModifierState('Shift')).toBe(true);
	});

	it('requires a type', () => {
		expect(() => Reflect.construct(MouseEvent, [])).toThrow(TypeError);
	});
});

describe('PointerEvent', () => {
	it('extends MouseEvent with pointer defaults', () => {
		const event = new PointerEvent('pointerdown');
		expect(event).toBeInstanceOf(MouseEvent);
		expect([event.pointerId, event.width, event.height, event.pressure]).toEqual([0, 1, 1, 0]);
		expect([event.pointerType, event.isPrimary]).toEqual(['', false]);
	});
});

describe('WheelEvent', () => {
	it('exposes delta mode constants and deltas', () => {
		const event = new WheelEvent('wheel', { deltaY: -1, deltaMode: WheelEvent.DOM_DELTA_LINE });
		expect([WheelEvent.DOM_DELTA_PIXEL, event.DOM_DELTA_LINE, WheelEvent.DOM_DELTA_PAGE]).toEqual([
			0, 1, 2,
		]);
		expect([event.deltaX, event.deltaY, event.deltaMode]).toEqual([0, -1, 1]);
	});
});
