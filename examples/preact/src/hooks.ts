import { createContext } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import type { Window } from '@clack/ui';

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
	useEffect(() => {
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
