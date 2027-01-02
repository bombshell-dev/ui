/** The GlobalEventHandlers names, without the `on` prefix, that a terminal can raise or a script can dispatch. */
export const globalEventHandlers = [
	'abort',
	'animationcancel',
	'animationend',
	'animationiteration',
	'animationstart',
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
	'transitioncancel',
	'transitionend',
	'transitionrun',
	'transitionstart',
	'wheel',
] as const;

type Handler = ((this: unknown, event: Event) => unknown) | null;

/** `on<name>` event handler IDL attributes, one per GlobalEventHandlers name. */
export type GlobalEventHandlers = {
	[Name in (typeof globalEventHandlers)[number] as `on${Name}`]: Handler;
};

interface Target {
	addEventListener(type: string, listener: (event: Event) => void): void;
	removeEventListener(type: string, listener: (event: Event) => void): void;
}

/** An active event handler: the current value and the one listener that calls it. */
interface Active {
	handler: NonNullable<Handler>;
	listener: (event: Event) => void;
}

const handlers = new WeakMap<object, Map<string, Active>>();

/**
 * Define `on<name>` event handler IDL attributes on `prototype`. The first handler adds one
 * listener, which keeps its place among the target's listeners while the handler is reassigned;
 * it calls whatever handler is current, and a `false` return cancels the event. Setting `null`
 * removes the listener, so a later handler is added after any listeners registered meanwhile.
 * https://html.spec.whatwg.org/multipage/webappapis.html#event-handler-attributes
 */
export function defineEventHandlers(prototype: object, names: readonly string[]): void {
	for (const name of names) {
		Object.defineProperty(prototype, `on${name}`, {
			configurable: true,
			enumerable: true,
			get(this: object): Handler {
				return handlers.get(this)?.get(name)?.handler ?? null;
			},
			set(this: Target, value: unknown) {
				const handler =
					typeof value === 'function' || (typeof value === 'object' && value !== null)
						? (value as NonNullable<Handler>)
						: null;
				let map = handlers.get(this);
				const active = map?.get(name);
				if (handler === null) {
					if (active) {
						this.removeEventListener(name, active.listener);
						map!.delete(name);
					}
					return;
				}
				if (active) {
					active.handler = handler;
					return;
				}
				if (!map) {
					map = new Map();
					handlers.set(this, map);
				}
				const entry: Active = {
					handler,
					listener(this: unknown, event: Event) {
						const current = entry.handler;
						if (typeof current !== 'function') {
							return;
						}
						if (current.call(this, event) === false) {
							event.preventDefault();
						}
					},
				};
				map.set(name, entry);
				this.addEventListener(name, entry.listener);
			},
		});
	}
}
