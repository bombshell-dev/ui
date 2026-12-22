/** The GlobalEventHandlers names, without the `on` prefix, that a terminal can raise or a script can dispatch. */
export const globalEventHandlers = [
	'abort',
	'auxclick',
	'beforeinput',
	'blur',
	'cancel',
	'change',
	'click',
	'close',
	'contextmenu',
	'dblclick',
	'error',
	'focus',
	'gotpointercapture',
	'input',
	'invalid',
	'keydown',
	'keypress',
	'keyup',
	'load',
	'lostpointercapture',
	'mousedown',
	'mouseenter',
	'mouseleave',
	'mousemove',
	'mouseout',
	'mouseover',
	'mouseup',
	'pointercancel',
	'pointerdown',
	'pointerenter',
	'pointerleave',
	'pointermove',
	'pointerout',
	'pointerover',
	'pointerup',
	'reset',
	'resize',
	'scroll',
	'scrollend',
	'select',
	'selectionchange',
	'selectstart',
	'submit',
	'toggle',
	'wheel',
] as const;

type Handler = ((this: unknown, event: Event) => unknown) | null;

/** `on<name>` event handler IDL attributes, one per GlobalEventHandlers name. */
export type GlobalEventHandlers = {
	[Name in (typeof globalEventHandlers)[number] as `on${Name}`]: Handler;
};

interface Target {
	addEventListener(type: string, listener: (event: Event) => void): void;
}

const handlers = new WeakMap<object, Map<string, Handler>>();

/**
 * Define `on<name>` event handler IDL attributes on `prototype`. The first non-null handler adds
 * one listener that stays registered, so its place among the target's listeners is kept across
 * reassignment; it calls whatever handler is current, and a `false` return cancels the event.
 */
export function defineEventHandlers(prototype: object, names: readonly string[]): void {
	for (const name of names) {
		Object.defineProperty(prototype, `on${name}`, {
			configurable: true,
			enumerable: true,
			get(this: object): Handler {
				return handlers.get(this)?.get(name) ?? null;
			},
			set(this: Target, value: unknown) {
				const handler =
					typeof value === 'function' || (typeof value === 'object' && value !== null)
						? (value as Handler)
						: null;
				let map = handlers.get(this);
				if (!map) {
					map = new Map();
					handlers.set(this, map);
				}
				const registered = map.has(name);
				map.set(name, handler);
				if (registered || handler === null) {
					return;
				}
				this.addEventListener(name, function (this: unknown, event: Event) {
					const current = handlers.get(this as object)?.get(name);
					if (typeof current !== 'function') {
						return;
					}
					if (current.call(this, event) === false) {
						event.preventDefault();
					}
				});
			},
		});
	}
}
