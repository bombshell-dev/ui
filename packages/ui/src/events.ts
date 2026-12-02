/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */

import { asciiLowercase } from './ascii.ts';

const NONE = 0;
const CAPTURING_PHASE = 1;
const AT_TARGET = 2;
const BUBBLING_PHASE = 3;

export function addEventListener(
	target: EventTarget,
	{
		type,
		listener,
		options = false,
	}: {
		type: string;
		listener: ListenerCallback | null;
		options?: ListenerOptions | boolean;
	},
): void {
	assertEventTarget(target);
	if (listener != null && typeof listener !== 'function' && typeof listener !== 'object') {
		throw new TypeError('Event listener must be a function or an object');
	}
	const dictionary = isOptionsObject(options) ? options : undefined;
	const capture = dictionary ? Boolean(dictionary.capture) : Boolean(options);
	// Native storage handles duplicates, once, passive and signal; capture
	// listeners live on a separate target so each phase can be dispatched alone.
	const native = {
		once: dictionary?.once,
		passive: dictionary?.passive,
		signal: dictionary?.signal,
	};
	if (listener != null) {
		nativeAddEventListener.call(
			listenerTarget(target, capture),
			`${type}`,
			wrapListener(listener),
			native,
		);
	}
}

export function removeEventListener(
	target: EventTarget,
	{
		type,
		listener,
		options = false,
	}: {
		type: string;
		listener: ListenerCallback | null;
		options?: EventListenerOptions | boolean;
	},
): void {
	assertEventTarget(target);
	if (listener != null && typeof listener !== 'function' && typeof listener !== 'object') {
		throw new TypeError('Event listener must be a function or an object');
	}
	const capture = isOptionsObject(options) ? Boolean(options.capture) : Boolean(options);
	const wrapper = listener == null ? undefined : wrappers.get(listener);
	if (wrapper) {
		nativeRemoveEventListener.call(listenerTarget(target, capture), `${type}`, wrapper);
	}
}

export function createEvent(eventInterface: string): Event {
	const name = `${eventInterface}`;
	if (!['event', 'events', 'htmlevents', 'svgevents'].includes(asciiLowercase(name))) {
		throw new DOMException(`Unsupported event interface: ${name}`, 'NotSupportedError');
	}
	const event = new Event('');
	stateFor(event).initialized = false;
	return event;
}

export function dispatch(
	node: EventTarget,
	{
		event,
		isTrusted,
		path = [node],
		target = node,
	}: { event: Event; isTrusted: boolean; path?: Iterable<EventTarget>; target?: EventTarget },
): boolean {
	assertEventTarget(node);
	if (!(event instanceof Event)) {
		throw new TypeError('dispatchEvent requires an Event');
	}
	if (event.eventPhase !== NONE || eventStates.get(event)?.dispatching) {
		throw new DOMException('Event is already dispatching', 'InvalidStateError');
	}
	const state = stateFor(event);
	if (!state.initialized) {
		throw new DOMException('Event is not initialized', 'InvalidStateError');
	}
	state.dispatching = true;
	state.target = target;
	state.isTrusted = isTrusted;
	state.path = [...path];

	const invoke = (currentTarget: EventTarget, capture: boolean): void => {
		if (state.stopped) {
			return;
		}
		state.currentTarget = currentTarget;
		state.eventPhase =
			currentTarget === node ? AT_TARGET : capture ? CAPTURING_PHASE : BUBBLING_PHASE;
		nativeDispatchEvent.call(listenerTarget(currentTarget, capture), event);
	};

	try {
		for (const currentTarget of state.path.toReversed()) {
			invoke(currentTarget, true);
		}
		for (const currentTarget of state.path) {
			invoke(currentTarget, false);
			if (!event.bubbles) {
				break;
			}
		}
		return !event.defaultPrevented;
	} finally {
		state.currentTarget = null;
		state.eventPhase = NONE;
		state.path = [];
		state.dispatching = false;
		state.stopped = false;
		state.immediatelyStopped = false;
	}
}

const nativeAddEventListener = EventTarget.prototype.addEventListener;
const nativeRemoveEventListener = EventTarget.prototype.removeEventListener;
const nativeDispatchEvent = EventTarget.prototype.dispatchEvent;
const nativePreventDefault = Event.prototype.preventDefault;
const nativeDefaultPrevented = Object.getOwnPropertyDescriptor(
	Event.prototype,
	'defaultPrevented',
)!.get!;

const captureTargets = new WeakMap<EventTarget, EventTarget>();

function listenerTarget(target: EventTarget, capture: boolean): EventTarget {
	if (!capture) {
		return target;
	}
	let captureTarget = captureTargets.get(target);
	if (!captureTarget) {
		captureTarget = new EventTarget();
		captureTargets.set(target, captureTarget);
	}
	return captureTarget;
}

const wrappers = new WeakMap<object, (event: Event) => void>();

function wrapListener(listener: NonNullable<ListenerCallback>): (event: Event) => void {
	let wrapper = wrappers.get(listener);
	if (!wrapper) {
		wrapper = (event) => {
			const state = eventStates.get(event);
			if (state?.immediatelyStopped) {
				return;
			}
			if (typeof listener === 'function') {
				listener.call(state?.currentTarget, event);
			} else {
				listener.handleEvent(event);
			}
		};
		wrappers.set(listener, wrapper);
	}
	return wrapper;
}

function isOptionsObject<T>(options: T | boolean): options is T {
	return options !== null && (typeof options === 'object' || typeof options === 'function');
}

function assertEventTarget(target: EventTarget): void {
	if (!(target instanceof EventTarget)) {
		throw new TypeError('Event listener methods require an EventTarget');
	}
}

function stateFor(event: Event): DispatchState {
	const existing = eventStates.get(event);
	if (existing) {
		return existing;
	}
	const state: DispatchState = {
		target: null,
		currentTarget: null,
		eventPhase: NONE,
		isTrusted: event.isTrusted,
		defaultPrevented: event.defaultPrevented,
		path: [],
		initialized: true,
		dispatching: false,
		stopped: event.cancelBubble,
		immediatelyStopped: false,
	};
	for (const name of [
		'target',
		'currentTarget',
		'eventPhase',
		'isTrusted',
		'defaultPrevented',
	] as const) {
		Object.defineProperty(event, name, {
			configurable: true,
			get: () => state[name],
		});
	}
	Object.defineProperties(event, {
		srcElement: {
			configurable: true,
			get: () => state.target,
		},
		composedPath: {
			configurable: true,
			writable: true,
			value: () => [...state.path],
		},
		cancelBubble: {
			configurable: true,
			get: () => state.stopped,
			set: (value: boolean) => {
				if (value) {
					state.stopped = true;
				}
			},
		},
		stopPropagation: {
			configurable: true,
			writable: true,
			value: () => {
				state.stopped = true;
			},
		},
		stopImmediatePropagation: {
			configurable: true,
			writable: true,
			value: () => {
				state.stopped = true;
				state.immediatelyStopped = true;
			},
		},
		preventDefault: {
			configurable: true,
			writable: true,
			value: () => {
				// Native ignores this for non-cancelable events and inside passive listeners.
				nativePreventDefault.call(event);
				if (nativeDefaultPrevented.call(event)) {
					state.defaultPrevented = true;
				}
			},
		},
		returnValue: {
			configurable: true,
			get: () => !event.defaultPrevented,
			set: (value: boolean) => {
				if (!value) {
					event.preventDefault();
				}
			},
		},
		initEvent: {
			configurable: true,
			writable: true,
			value(type: string, bubbles = false, cancelable = false): void {
				if (arguments.length === 0) {
					throw new TypeError('initEvent requires an event type');
				}
				type = `${type}`;
				if (state.dispatching) {
					return;
				}
				Event.prototype.initEvent.call(event, type, bubbles, cancelable);
				state.target = null;
				state.isTrusted = false;
				state.defaultPrevented = false;
				state.initialized = true;
				state.stopped = false;
				state.immediatelyStopped = false;
			},
		},
	});
	eventStates.set(event, state);
	return state;
}

export type ListenerCallback = Parameters<EventTarget['addEventListener']>[1];
export type ListenerOptions = Exclude<
	Parameters<EventTarget['addEventListener']>[2],
	boolean | undefined
>;

interface DispatchState {
	target: EventTarget | null;
	currentTarget: EventTarget | null;
	eventPhase: number;
	isTrusted: boolean;
	defaultPrevented: boolean;
	path: EventTarget[];
	initialized: boolean;
	dispatching: boolean;
	stopped: boolean;
	immediatelyStopped: boolean;
}

const eventStates = new WeakMap<Event, DispatchState>();
