import type { ReadonlySignal } from '@preact/signals';
import type { ColorValue } from '@clack/ui';
import { easeIn, LOG_LIFETIME, padded, useEventLog, type EventLog } from '../event-log.ts';
import { useMediaQuery } from '../hooks.ts';

/** The pointer's position and the latest events, fading out. */
export function EventPane() {
	const log = useEventLog();
	return (
		<div class="events">
			<PointerReadout log={log} />
			<Entries log={log} />
		</div>
	);
}

function PointerReadout({ log }: { log: EventLog }) {
	const pointer = log.pointer.value;
	return (
		<div class="pointer">
			<span class="subtle">pointer</span>
			<Coordinate value={pointer?.[0]} />
			<Coordinate value={pointer?.[1]} />
		</div>
	);
}

/** One coordinate of the readout, on a subtle fill. */
function Coordinate({ value }: { value: number | undefined }) {
	return <span class="coordinate">{padded(value)}</span>;
}

function Entries({ log }: { log: EventLog }) {
	const dark = useMediaQuery('(prefers-color-scheme: dark)');
	const now = log.now.value;
	return (
		<>
			{log.entries.value.map((entry) => (
				<span key={entry.id} style={{ color: faded(dark, now - entry.at) }}>
					{entry.text}
				</span>
			))}
		</>
	);
}

/** The app's ink, fading out with CSS `ease-in` over the log's lifetime. */
function faded(dark: ReadonlySignal<boolean>, age: number): ColorValue {
	return ink(dark.value, 1 - easeIn(Math.min(1, Math.max(0, age / LOG_LIFETIME))));
}

/**
 * The event log's ink, which fades in JS: white on dark terminals, black on light ones, at an
 * opacity that tty blends over the terminal's background. The rest of the app's colors are in
 * app.css, which picks its ink with `light-dark()`. Inline styles don't take `light-dark()` yet.
 */
function ink(dark: boolean, opacity: number): ColorValue {
	const channels = dark ? '255 255 255' : '0 0 0';
	return `rgb(${channels} / ${opacity.toFixed(2)})`;
}
