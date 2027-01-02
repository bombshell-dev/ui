import { padded, useEventLog, type EventLog } from '../event-log.ts';

/** The pointer's position and the latest events, fading out. */
export function EventPane() {
	const log = useEventLog();
	return (
		<div className="events" role="log">
			<PointerReadout log={log} />
			{/* app.css fades each entry out as it's added, and puts its label in the sidebar's label column. */}
			{log.entries.map((entry) => (
				<span key={entry.id} className="entry">
					<span className="what">{entry.label}</span>
					{entry.value}
				</span>
			))}
		</div>
	);
}

function PointerReadout({ log }: { log: EventLog }) {
	const { pointer } = log;
	return (
		<div className="pointer">
			<span className="what subtle">pointer</span>
			<Coordinate value={pointer?.[0]} />
			<Coordinate value={pointer?.[1]} />
		</div>
	);
}

/** One coordinate of the readout, on a subtle fill. */
function Coordinate({ value }: { value: number | undefined }) {
	return <span className="coordinate">{padded(value)}</span>;
}
