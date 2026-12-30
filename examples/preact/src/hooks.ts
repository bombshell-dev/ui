import { useSignal, type ReadonlySignal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { Element, Window } from '@clack/ui';

/**
 * The window the app renders into. Each `createUI` has its own, so the hooks below read it from here
 * rather than from a global.
 */
export const WindowContext = createContext<Window | null>(null);

/** Thrown when the app renders without a window to listen to, as in a document from `new Document()`. */
export class MissingWindowError extends Error {
	override name = 'MissingWindowError';
	/** Where the window was needed. */
	readonly where: string;

	constructor({ where }: { where: string }) {
		super(`${where} needs a window: mount the app into a document that createUI made.`);
		this.where = where;
	}
}

export function useWindow(): Window {
	const window = useContext(WindowContext);
	if (!window) {
		throw new MissingWindowError({ where: 'useWindow' });
	}
	return window;
}

/** The latest value of `value`, for callbacks registered once that must not go stale. */
function useLatest<T>(value: T): { readonly current: T } {
	const ref = useRef(value);
	ref.current = value;
	return ref;
}

/**
 * Listens for `type` on the document, so the listener hears events from every cell, not just the
 * app's own.
 */
export function useDocumentEvent<E extends Event>(
	type: string,
	listener: (event: E) => void,
): void {
	const window = useWindow();
	const latest = useLatest(listener);
	// A layout effect, so the listener is in place by the time the app has painted.
	useLayoutEffect(() => {
		const handle = (event: Event): void => latest.current(event as E);
		window.document.addEventListener(type, handle);
		return () => window.document.removeEventListener(type, handle);
	}, [window, type]);
}

/**
 * Schedules callbacks on timers, and cancels any still pending when the component unmounts.
 * Returns a function that runs `callback` after `delay` milliseconds.
 */
export function useTimeouts(): (callback: () => void, delay: number) => void {
	const pending = useRef(new Set<ReturnType<typeof setTimeout>>());
	useEffect(() => {
		const timers = pending.current;
		return () => {
			for (const timer of timers) {
				clearTimeout(timer);
			}
			timers.clear();
		};
	}, []);
	return (callback, delay) => {
		const timer = setTimeout(() => {
			pending.current.delete(timer);
			callback();
		}, delay);
		pending.current.add(timer);
	};
}

/** The document's focused element, as a signal that follows focus as it moves. */
export function useActiveElement(): ReadonlySignal<Element | null> {
	const window = useWindow();
	const active = useSignal<Element | null>(window.document.activeElement);
	const update = (): void => {
		// During `focusout` the old element is still active; read once focus has settled.
		queueMicrotask(() => {
			active.value = window.document.activeElement;
		});
	};
	useDocumentEvent('focusin', update);
	useDocumentEvent('focusout', update);
	return active;
}

/**
 * The keys held down, as a signal of their names: the DOM `key`, with `^` in front while Control is held, as
 * in `^c`. A press counts as held for at least `minimum` milliseconds, so it still shows on terminals that
 * report no releases, where ui makes the keyup up right after the keydown.
 */
export function useHeldKeys(minimum = 150): ReadonlySignal<ReadonlySet<string>> {
	const held = useSignal<ReadonlySet<string>>(new Set());
	const presses = useRef(new Map<string, number>());
	const after = useTimeouts();
	const nameOf = ({ key, ctrlKey }: KeyboardEvent): string =>
		ctrlKey ? `^${key.toLowerCase()}` : key;
	const release = (name: string, at: number): void => {
		// A later press of the same key owns it now.
		if (presses.current.get(name) === at) {
			presses.current.delete(name);
			held.value = new Set([...held.peek()].filter((key) => key !== name));
		}
	};
	useDocumentEvent<KeyboardEvent>('keydown', (event) => {
		const name = nameOf(event);
		presses.current.set(name, performance.now());
		if (!held.peek().has(name)) {
			held.value = new Set([...held.peek(), name]);
		}
	});
	useDocumentEvent<KeyboardEvent>('keyup', (event) => {
		const name = nameOf(event);
		const at = presses.current.get(name);
		if (at !== undefined) {
			after(() => release(name, at), Math.max(0, at + minimum - performance.now()));
		}
	});
	return held;
}
