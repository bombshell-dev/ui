/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import type { EventOptions } from './dom.ts';
import { Window } from './window.ts';

export interface UIEventInit extends EventOptions {
	view?: Window | null;
	detail?: number;
}

export class UIEvent extends Event {
	readonly view: Window | null;
	readonly detail: number;

	constructor(type: string, options: UIEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('UIEvent requires a type');
		}
		options ??= {};
		super(type, options);
		const view = options.view ?? null;
		if (view !== null && !(view instanceof Window)) {
			throw new TypeError('UIEvent view must be a Window');
		}
		this.view = view;
		this.detail = toLong(options.detail);
	}
}

export interface EventModifierInit extends UIEventInit {
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
}

export interface MouseEventInit extends EventModifierInit {
	screenX?: number;
	screenY?: number;
	clientX?: number;
	clientY?: number;
	movementX?: number;
	movementY?: number;
	button?: number;
	buttons?: number;
	relatedTarget?: EventTarget | null;
}

export class MouseEvent extends UIEvent {
	readonly screenX: number;
	readonly screenY: number;
	readonly clientX: number;
	readonly clientY: number;
	readonly movementX: number;
	readonly movementY: number;
	readonly button: number;
	readonly buttons: number;
	readonly relatedTarget: EventTarget | null;
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;

	constructor(type: string, options: MouseEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('MouseEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.screenX = toDouble(options.screenX);
		this.screenY = toDouble(options.screenY);
		this.clientX = toDouble(options.clientX);
		this.clientY = toDouble(options.clientY);
		this.movementX = toDouble(options.movementX);
		this.movementY = toDouble(options.movementY);
		this.button = (Number(options.button ?? 0) << 16) >> 16;
		this.buttons = Number(options.buttons ?? 0) & 0xffff;
		this.relatedTarget = options.relatedTarget ?? null;
		this.altKey = Boolean(options.altKey);
		this.ctrlKey = Boolean(options.ctrlKey);
		this.metaKey = Boolean(options.metaKey);
		this.shiftKey = Boolean(options.shiftKey);
	}

	// The viewport doesn't scroll, so page and client coordinates are the same.
	get pageX(): number {
		return this.clientX;
	}

	get pageY(): number {
		return this.clientY;
	}

	get x(): number {
		return this.clientX;
	}

	get y(): number {
		return this.clientY;
	}

	getModifierState(key: string): boolean {
		switch (key) {
			case 'Alt':
				return this.altKey;
			case 'Control':
				return this.ctrlKey;
			case 'Meta':
				return this.metaKey;
			case 'Shift':
				return this.shiftKey;
			default:
				return false;
		}
	}
}

export interface PointerEventInit extends MouseEventInit {
	pointerId?: number;
	width?: number;
	height?: number;
	pressure?: number;
	tangentialPressure?: number;
	tiltX?: number;
	tiltY?: number;
	twist?: number;
	altitudeAngle?: number;
	azimuthAngle?: number;
	pointerType?: string;
	isPrimary?: boolean;
	coalescedEvents?: PointerEvent[];
	predictedEvents?: PointerEvent[];
}

export class PointerEvent extends MouseEvent {
	readonly pointerId: number;
	readonly width: number;
	readonly height: number;
	readonly pressure: number;
	readonly tangentialPressure: number;
	readonly tiltX: number;
	readonly tiltY: number;
	readonly twist: number;
	readonly altitudeAngle: number;
	readonly azimuthAngle: number;
	readonly pointerType: string;
	readonly isPrimary: boolean;
	readonly #coalescedEvents: PointerEvent[];
	readonly #predictedEvents: PointerEvent[];

	constructor(type: string, options: PointerEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('PointerEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.pointerId = toLong(options.pointerId);
		this.width = toDouble(options.width ?? 1);
		this.height = toDouble(options.height ?? 1);
		this.pressure = toDouble(options.pressure);
		this.tangentialPressure = toDouble(options.tangentialPressure);
		this.tiltX = toLong(options.tiltX);
		this.tiltY = toLong(options.tiltY);
		this.twist = toLong(options.twist);
		this.altitudeAngle = toDouble(options.altitudeAngle ?? Math.PI / 2);
		this.azimuthAngle = toDouble(options.azimuthAngle);
		this.pointerType = options.pointerType === undefined ? '' : `${options.pointerType}`;
		this.isPrimary = Boolean(options.isPrimary);
		this.#coalescedEvents = [...(options.coalescedEvents ?? [])];
		this.#predictedEvents = [...(options.predictedEvents ?? [])];
	}

	getCoalescedEvents(): PointerEvent[] {
		return [...this.#coalescedEvents];
	}

	getPredictedEvents(): PointerEvent[] {
		return [...this.#predictedEvents];
	}
}

export interface WheelEventInit extends MouseEventInit {
	deltaX?: number;
	deltaY?: number;
	deltaZ?: number;
	deltaMode?: number;
}

export class WheelEvent extends MouseEvent {
	static readonly DOM_DELTA_PIXEL = 0;
	static readonly DOM_DELTA_LINE = 1;
	static readonly DOM_DELTA_PAGE = 2;

	readonly DOM_DELTA_PIXEL = WheelEvent.DOM_DELTA_PIXEL;
	readonly DOM_DELTA_LINE = WheelEvent.DOM_DELTA_LINE;
	readonly DOM_DELTA_PAGE = WheelEvent.DOM_DELTA_PAGE;

	readonly deltaX: number;
	readonly deltaY: number;
	readonly deltaZ: number;
	readonly deltaMode: number;

	constructor(type: string, options: WheelEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('WheelEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.deltaX = toDouble(options.deltaX);
		this.deltaY = toDouble(options.deltaY);
		this.deltaZ = toDouble(options.deltaZ);
		this.deltaMode = Number(options.deltaMode ?? 0) >>> 0;
	}
}

function toDouble(value: number | undefined): number {
	const number = Number(value ?? 0);
	if (!Number.isFinite(number)) {
		throw new TypeError('Value is not a finite number');
	}
	return number;
}

function toLong(value: number | undefined): number {
	return Number(value ?? 0) | 0;
}
