/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */

import { asciiLowercase } from '../dom/ascii.ts';
import { activationBehaviorOf, isActivationEvent, type ActivationBehavior } from './activation.ts';

const NONE = 0;
const CAPTURING_PHASE = 1;
const AT_TARGET = 2;
const BUBBLING_PHASE = 3;

export const eventParent: unique symbol = Symbol('event parent');

/** Use the DOM dispatcher even on a window initialized without running its constructor. */
export abstract class DOMEventTarget extends EventTarget {
	// Nodes supply their parent at dispatch time so this base class needn't import its subclasses.
	// https://dom.spec.whatwg.org/#get-the-parent
	[eventParent]?(event: Event): EventTarget | null;

	override addEventListener(
		this: EventTarget,
		type: string,
		listener: ListenerCallback | null,
		options: ListenerOptions | boolean = false,
	): void {
		if (arguments.length < 2) {
			throw new TypeError('addEventListener requires two arguments');
		}
		addEventListener(this, { type, listener, options });
	}

	override removeEventListener(
		this: EventTarget,
		type: string,
		listener: ListenerCallback | null,
		options: EventListenerOptions | boolean = false,
	): void {
		if (arguments.length < 2) {
			throw new TypeError('removeEventListener requires two arguments');
		}
		removeEventListener(this, { type, listener, options });
	}

	override dispatchEvent(this: EventTarget, event: Event): boolean {
		return dispatch(this, { event, isTrusted: false });
	}
}

function assertListener(listener: ListenerCallback | null): void {
	if (listener != null && typeof listener !== 'function' && typeof listener !== 'object') {
		throw new TypeError('Event listener must be a function or an object');
	}
}

/** Listener options given as a Web IDL dictionary, or undefined for the boolean `capture` form. */
function asDictionary<T extends EventListenerOptions>(options: T | boolean): T | undefined {
	return options !== null && (typeof options === 'object' || typeof options === 'function')
		? options
		: undefined;
}

function addEventListener(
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
	type = `${type}`;
	assertListener(listener);
	const dictionary = asDictionary(options);
	const capture = dictionary ? Boolean(dictionary.capture) : Boolean(options);
	const once = Boolean(dictionary?.once);
	const passive = Boolean(dictionary?.passive);
	const signal = dictionary?.signal;
	if (signal !== undefined && !(signal instanceof AbortSignal)) {
		throw new TypeError('signal must be an AbortSignal');
	}
	if (listener == null || signal?.aborted) {
		return;
	}

	let registry = eventRegistries.get(target);
	if (!registry) {
		registry = new Map();
		eventRegistries.set(target, registry);
	}
	let listeners = registry.get(type);
	if (!listeners) {
		listeners = { capture: new Map(), bubble: new Map() };
		registry.set(type, listeners);
	}
	const map = capture ? listeners.capture : listeners.bubble;
	const existing = map.get(listener);
	if (existing) {
		if (!existing.signal?.aborted) {
			return;
		}
		removeRegistration(map, existing);
	}
	const registration: EventRegistration = {
		listener,
		once,
		passive,
		removed: false,
		signal: signal ? AbortSignal.any([signal]) : undefined,
		abort: undefined,
	};
	map.set(listener, registration);
	if (registration.signal) {
		// A private dependent signal is unaffected by public abort event listeners.
		registration.abort = () => removeRegistration(map, registration);
		registration.signal.addEventListener('abort', registration.abort, { once: true });
	}
}

/** Whether `target` has any listener for `type`, in either phase. */
export function hasEventListeners(target: EventTarget, type: string): boolean {
	const listeners = eventRegistries.get(target)?.get(type);
	return listeners !== undefined && listeners.capture.size + listeners.bubble.size > 0;
}

function removeEventListener(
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
	type = `${type}`;
	assertListener(listener);
	const dictionary = asDictionary(options);
	const capture = dictionary ? Boolean(dictionary.capture) : Boolean(options);
	if (listener == null) {
		return;
	}
	const listeners = eventRegistries.get(target)?.get(type);
	const map = capture ? listeners?.capture : listeners?.bubble;
	const registration = map?.get(listener);
	if (map && registration) {
		removeRegistration(map, registration);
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
	{ event, isTrusted, target = node }: { event: Event; isTrusted: boolean; target?: EventTarget },
): boolean {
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
	const path: EventTarget[] = [];
	let current: DOMEventTarget | null = node;
	while (current) {
		path.push(current);
		current = current[eventParent]?.(event) ?? null;
	}
	// A click runs the activation behavior of its target, or else of the nearest ancestor that has one.
	// https://dom.spec.whatwg.org/#concept-event-dispatch
	let activationTarget: ActivationBehavior | null = null;
	if (isActivationEvent(event)) {
		for (const candidate of event.bubbles ? path : path.slice(0, 1)) {
			activationTarget = activationBehaviorOf(candidate);
			if (activationTarget) {
				break;
			}
		}
	}
	state.dispatching = true;
	state.target = target;
	state.isTrusted = isTrusted;
	state.path = path;

	const invoke = (currentTarget: EventTarget, capture: boolean): void => {
		if (state.stopped) {
			return;
		}
		state.currentTarget = currentTarget;
		state.eventPhase =
			currentTarget === node ? AT_TARGET : capture ? CAPTURING_PHASE : BUBBLING_PHASE;

		const listeners = eventRegistries.get(currentTarget)?.get(event.type);
		const map = capture ? listeners?.capture : listeners?.bubble;
		if (!map) {
			return;
		}
		const registrations = [...map.values()];
		for (const registration of registrations) {
			if (registration.removed) {
				continue;
			}
			if (registration.signal?.aborted) {
				removeRegistration(map, registration);
				continue;
			}
			if (registration.once) {
				removeRegistration(map, registration);
			}
			state.passive = registration.passive;
			try {
				if (typeof registration.listener === 'function') {
					registration.listener.call(currentTarget, event);
				} else {
					registration.listener.handleEvent(event);
				}
			} catch (error) {
				queueMicrotask(() => {
					throw error;
				});
			} finally {
				state.passive = false;
			}
			if (state.immediatelyStopped) {
				break;
			}
		}
	};

	activationTarget?.preActivate?.();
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
	} finally {
		state.currentTarget = null;
		state.eventPhase = NONE;
		state.path = [];
		state.dispatching = false;
		state.stopped = false;
		state.immediatelyStopped = false;
		state.passive = false;
	}
	if (activationTarget) {
		if (event.defaultPrevented) {
			activationTarget.cancel?.();
		} else {
			activationTarget.activate(event);
		}
	}
	return !event.defaultPrevented;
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
		passive: false,
	};
	const preventDefault = (): void => {
		if (event.cancelable && !state.passive) {
			state.defaultPrevented = true;
		}
	};
	Object.defineProperties(event, {
		target: accessor(() => state.target),
		currentTarget: accessor(() => state.currentTarget),
		eventPhase: accessor(() => state.eventPhase),
		isTrusted: accessor(() => state.isTrusted),
		defaultPrevented: accessor(() => state.defaultPrevented),
		srcElement: accessor(() => state.target),
		cancelBubble: accessor(
			() => state.stopped,
			(value) => {
				if (value) {
					state.stopped = true;
				}
			},
		),
		returnValue: accessor(
			() => !event.defaultPrevented,
			(value) => {
				if (!value) {
					preventDefault();
				}
			},
		),
		composedPath: method(() => [...state.path]),
		stopPropagation: method(() => {
			state.stopped = true;
		}),
		stopImmediatePropagation: method(() => {
			state.stopped = true;
			state.immediatelyStopped = true;
		}),
		preventDefault: method(preventDefault),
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

function accessor<T>(get: () => T, set?: (value: T) => void): PropertyDescriptor {
	return { configurable: true, get, set };
}

function method(value: () => unknown): PropertyDescriptor {
	return { configurable: true, writable: true, value };
}

function removeRegistration(
	map: Map<ListenerCallback, EventRegistration>,
	registration: EventRegistration,
): void {
	if (registration.removed) {
		return;
	}
	registration.removed = true;
	map.delete(registration.listener);
	if (registration.abort) {
		registration.signal?.removeEventListener('abort', registration.abort);
	}
}

export type ListenerCallback = Parameters<EventTarget['addEventListener']>[1];
type ListenerOptions = Exclude<Parameters<EventTarget['addEventListener']>[2], boolean | undefined>;

type ListenerRegistry = Map<
	string,
	{
		capture: Map<ListenerCallback, EventRegistration>;
		bubble: Map<ListenerCallback, EventRegistration>;
	}
>;

interface EventRegistration {
	listener: ListenerCallback;
	once: boolean;
	passive: boolean;
	removed: boolean;
	signal: AbortSignal | undefined;
	abort: (() => void) | undefined;
}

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
	passive: boolean;
}

const eventStates = new WeakMap<Event, DispatchState>();
const eventRegistries = new WeakMap<EventTarget, ListenerRegistry>();
