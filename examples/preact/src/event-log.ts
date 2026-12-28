import { computed, useSignal, type ReadonlySignal } from '@preact/signals';
import { useMemo, useRef } from 'preact/hooks';
import { useAnimationFrames, useDocumentEvent } from './hooks.ts';

export type Point = readonly [x: number, y: number];

export interface LogEntry {
	id: number;
	text: string;
	/** When the event happened, from `performance.now()`. */
	at: number;
}

export interface EventLog {
	/** Where the pointer last was, anywhere in the terminal. */
	readonly pointer: ReadonlySignal<Point | null>;
	/** The latest events, newest first, until they fade out. */
	readonly entries: ReadonlySignal<readonly LogEntry[]>;
	/** The time the fade is at, which advances every frame while any entry is fading. */
	readonly now: ReadonlySignal<number>;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/** How long, in milliseconds, an event takes to fade out of the log. */
export const LOG_LIFETIME = 600;

/**
 * Logs pointer and key events from the whole document, and drops each entry once it has faded out.
 */
export function useEventLog(): EventLog {
	const pointer = useSignal<Point | null>(null);
	const entries = useSignal<readonly LogEntry[]>([]);
	const now = useSignal(performance.now());
	const nextId = useRef(0);
	const fading = useMemo(() => computed(() => entries.value.length > 0), []);

	const record = (text: string, point?: Point): void => {
		if (point) {
			pointer.value = point;
		}
		const at = performance.now();
		now.value = at;
		entries.value = [{ id: nextId.current++, text, at }, ...entries.peek()].slice(0, LOG_LIMIT);
	};

	useDocumentEvent<PointerEvent>('pointermove', ({ clientX, clientY }) => {
		pointer.value = [clientX, clientY];
	});
	useDocumentEvent<PointerEvent>('pointerdown', ({ button, clientX, clientY }) =>
		record(`down ${button} ${coords(clientX, clientY)}`, [clientX, clientY]),
	);
	useDocumentEvent<PointerEvent>('pointerup', ({ button, clientX, clientY }) =>
		record(`up   ${button} ${coords(clientX, clientY)}`, [clientX, clientY]),
	);
	useDocumentEvent<MouseEvent>('click', ({ clientX, clientY }) =>
		record(`click  ${coords(clientX, clientY)}`, [clientX, clientY]),
	);
	useDocumentEvent<WheelEvent>('wheel', ({ deltaY, clientX, clientY }) =>
		record(`wheel${deltaY < 0 ? '↑' : '↓'} ${coords(clientX, clientY)}`, [clientX, clientY]),
	);
	useDocumentEvent<KeyboardEvent>('keydown', ({ key }) => record(`key  ${key}`));

	useAnimationFrames(fading, (timestamp) => {
		now.value = timestamp;
		entries.value = entries.peek().filter((entry) => timestamp - entry.at < LOG_LIFETIME);
	});

	return { pointer, entries, now };
}

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
export function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/** Pointer coordinates for the log, in the readout's columns. */
function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
}

/**
 * CSS `ease-in`, `cubic-bezier(0.42, 0, 1, 1)`: the curve's y where its x is `t`. The curve's x
 * rises monotonically, so bisection finds its parameter.
 * https://drafts.csswg.org/css-easing/#cubic-bezier-easing-functions
 */
export function easeIn(t: number): number {
	const bezier = (u: number, [p1, p2]: readonly [number, number]): number =>
		3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u ** 2 * p2 + u ** 3;
	let low = 0;
	let high = 1;
	for (let i = 0; i < 20; i++) {
		const mid = (low + high) / 2;
		if (bezier(mid, [0.42, 1]) < t) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return bezier((low + high) / 2, [0, 1]);
}
