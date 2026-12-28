import { useSignal, type ReadonlySignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { useDocumentEvent, useTimeouts } from './hooks.ts';

export type Point = readonly [x: number, y: number];

export interface LogEntry {
	id: number;
	text: string;
}

export interface EventLog {
	/** Where the pointer last was, anywhere in the terminal. */
	readonly pointer: ReadonlySignal<Point | null>;
	/** The latest events, newest first, until they have faded out. */
	readonly entries: ReadonlySignal<readonly LogEntry[]>;
}

/** How many events the log keeps, newest first. */
const LOG_LIMIT = 8;
/**
 * How long, in milliseconds, an entry stays in the log: as long as app.css's `fade-out` animation takes to
 * fade it out.
 */
const LOG_LIFETIME = 600;

/**
 * Logs pointer and key events from the whole document, and drops each entry once it has faded out. CSS does
 * the fading.
 */
export function useEventLog(): EventLog {
	const pointer = useSignal<Point | null>(null);
	const entries = useSignal<readonly LogEntry[]>([]);
	const nextId = useRef(0);
	const after = useTimeouts();

	const record = (text: string, point?: Point): void => {
		if (point) {
			pointer.value = point;
		}
		const id = nextId.current++;
		entries.value = [{ id, text }, ...entries.peek()].slice(0, LOG_LIMIT);
		after(() => {
			entries.value = entries.peek().filter((entry) => entry.id !== id);
		}, LOG_LIFETIME);
	};

	useDocumentEvent<PointerEvent>('pointermove', ({ clientX, clientY }) => {
		pointer.value = [clientX, clientY];
	});
	useDocumentEvent<PointerEvent>('pointerdown', ({ button, clientX, clientY }) =>
		record(row(`down ${button}`, coords(clientX, clientY)), [clientX, clientY]),
	);
	useDocumentEvent<PointerEvent>('pointerup', ({ button, clientX, clientY }) =>
		record(row(`up   ${button}`, coords(clientX, clientY)), [clientX, clientY]),
	);
	// A click with no pointer behind it, such as the one a label forwards to its control or a key's, has no
	// position, so only clicks a press made (detail 1 and up) are logged.
	useDocumentEvent<MouseEvent>('click', ({ detail, clientX, clientY }) => {
		if (detail > 0) {
			record(row('click', coords(clientX, clientY)), [clientX, clientY]);
		}
	});
	useDocumentEvent<WheelEvent>('wheel', ({ deltaY, clientX, clientY }) =>
		record(row(`wheel${deltaY < 0 ? '↑' : '↓'}`, coords(clientX, clientY)), [clientX, clientY]),
	);
	useDocumentEvent<KeyboardEvent>('keydown', ({ key }) => record(row('key', key)));

	return { pointer, entries };
}

/** A coordinate right-aligned in a fixed width, so the readout doesn't shift as it changes. */
export function padded(value: number | undefined): string {
	return String(value ?? '-').padStart(3);
}

/**
 * The sidebar's grid: a label column as wide as `pointer`, then a cell, then values, so the log's coordinates
 * line up under the readout's and the shortcuts' actions under both. app.css sizes the other columns to match.
 */
export const LABEL_CELLS = 7;

/** A log row on the sidebar's grid. */
function row(label: string, value: string): string {
	return `${label.padEnd(LABEL_CELLS)} ${value}`;
}

/** Pointer coordinates for the log, in the readout's columns. */
function coords(x: number, y: number): string {
	return `${padded(x)} ${padded(y)}`;
}
