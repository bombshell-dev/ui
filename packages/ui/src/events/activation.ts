/**
 * Activation behavior, the action an element takes when it is clicked, whether by a pointer, a key or
 * `click()`. It runs as part of dispatching a `click` `MouseEvent`, after the listeners, and only when
 * none of them canceled it.
 * https://dom.spec.whatwg.org/#eventtarget-activation-behavior
 */
export interface ActivationBehavior {
	/** Runs before any listener, such as toggling a checkbox, so that listeners see the new state. */
	preActivate?(): void;
	/** Undoes `preActivate` when a listener canceled the event. */
	cancel?(): void;
	/** The action itself, run when no listener canceled the event. */
	activate(event: Event): void;
}

/**
 * The key under which an element offers its activation behavior. The behavior can depend on the
 * element's state, such as an input's type, so it is asked for each time a `click` is dispatched, and
 * `null` means the element has none right now.
 */
export const activation: unique symbol = Symbol('activation behavior');

export interface Activatable {
	[activation](): ActivationBehavior | null;
}

/** The activation behavior `target` has right now, if any. */
export function activationBehaviorOf(target: EventTarget): ActivationBehavior | null {
	const activatable = target as Partial<Activatable>;
	return typeof activatable[activation] === 'function' ? activatable[activation]() : null;
}

/**
 * Every `MouseEvent`, recorded by its constructor. Dispatch checks this set rather than the class, so
 * that it doesn't load the UI Events classes, which need `Window`.
 */
export const mouseEvents: WeakSet<Event> = new WeakSet();

/** Whether dispatching `event` runs activation behavior: it is a `MouseEvent` named `click`. */
export function isActivationEvent(event: Event): boolean {
	return event.type === 'click' && mouseEvents.has(event);
}
