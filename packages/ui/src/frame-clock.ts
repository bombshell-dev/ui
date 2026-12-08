/* oxlint-disable bombshell-dev/exported-function-async -- Clock factories create synchronous scheduling policies. */
/* oxlint-disable bombshell-dev/no-generic-error -- A numeric range check needs no custom error type. */

/**
 * Used by the UI render loop to find the next frame boundary.
 */
export interface FrameClock {
	/**
	 * Get the next frame. If the signal is aborted either when next
	 * is called, or while the response is pending, a compliant FrameClock
	 * MUST clean up any resources and return immediately.
	 *
	 * Only one owner should call next()
	 */
	next(signal: AbortSignal): Promise<number>;
}

/**
 * The next frame boundary is literally as soon as the runtime can
 * resolve a promise.
 */
export function asap(): FrameClock {
	return {
		async next() {
			return performance.now();
		},
	};
}

/**
 * Wait for the next boundary at the given frames per second.
 */
export function fps(rate: number): FrameClock {
	const maxTimerDelay = 2_147_483_647;
	const minRate = 1000 / maxTimerDelay;
	if (!Number.isFinite(rate) || rate < minRate) {
		throw new RangeError(`Frame rate must be finite and at least ${minRate} fps`);
	}

	const period = 1000 / rate;
	const origin = performance.now();

	// frame offset of the frame at or below `timestamp`
	// origin is frame 0, origin + period is frame 1, etc...
	const frameAt = (timestamp: number): number => Math.trunc((timestamp - origin) / period);

	// keep the last frame so we never return the same frame twice.
	let last = frameAt(origin);

	return {
		async next(signal) {
			if (signal.aborted) {
				return performance.now();
			}

			const requestedAt = performance.now();

			const roundoff = Math.min(period / 2, 2 * Number.EPSILON * Math.max(requestedAt, period));
			const target = Math.max(last, frameAt(requestedAt + roundoff)) + 1;
			const hasExactIndex = Number.isSafeInteger(target);
			// Once individual frame indices lose precision, wait one period from this request.
			const deadline = hasExactIndex ? origin + target * period : requestedAt + period;
			const delay = deadline - requestedAt;

			return new Promise<number>((resolve) => {
				const done = (): void => {
					const now = performance.now();
					const prematurity = deadline - now;

					// If we wake up early, wait until the target arrives.
					if (!signal.aborted && prematurity > 0) {
						timeout = setTimeout(done, Math.min(maxTimerDelay, Math.ceil(prematurity)));
						return;
					}

					clearTimeout(timeout);
					signal.removeEventListener('abort', done);

					if (!signal.aborted && hasExactIndex) {
						last = Math.max(last, target);
					}

					resolve(now);
				};
				let timeout = setTimeout(done, Math.min(maxTimerDelay, Math.ceil(delay)));
				signal.addEventListener('abort', done, { once: true });
			});
		},
	};
}
