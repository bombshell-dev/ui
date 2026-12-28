import { useSignal, useSignalEffect, type ReadonlySignal } from '@preact/signals';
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

/** Whether `query` matches, as a signal that follows the terminal's changes. */
export function useMediaQuery(query: string): ReadonlySignal<boolean> {
	const window = useWindow();
	const list = window.matchMedia(query);
	const matches = useSignal(list.matches);
	useEffect(() => {
		const update = (): void => {
			matches.value = list.matches;
		};
		update();
		list.addEventListener('change', update);
		return () => list.removeEventListener('change', update);
	}, [list]);
	return matches;
}

/** Calls `step` on every animation frame while `active` is true. */
export function useAnimationFrames(
	active: ReadonlySignal<boolean>,
	step: (timestamp: number) => void,
): void {
	const window = useWindow();
	const latest = useLatest(step);
	useSignalEffect(() => {
		if (!active.value) {
			return;
		}
		let frame = window.requestAnimationFrame(function tick(timestamp) {
			latest.current(timestamp);
			frame = window.requestAnimationFrame(tick);
		});
		return () => window.cancelAnimationFrame(frame);
	});
}
