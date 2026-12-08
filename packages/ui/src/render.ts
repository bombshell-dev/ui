import type { Node } from './dom.ts';
import type { FrameClock } from './frame-clock.ts';

export interface RenderApiOptions {
	clock: FrameClock;
	signal: AbortSignal;
}

/**
 * Drives a single `for await` rendering loop.
 *
 * `request()` asks the loop to run. Multiple requests before the iterator
 * yields are combined into one pass through the loop, including all changed
 * nodes and their ancestors. Each pass receives its own change-set snapshot.
 *
 * The caller renders and awaits its output write inside the loop. Any requests
 * made during that work cause one more pass after it finishes.
 *
 * Aborting the signal ends iteration.
 */
export class RenderApi {
	#signal: AbortSignal;
	#requested = Promise.withResolvers<void>();
	#changes = new Set<Node>();
	#clock: FrameClock;

	constructor({ clock, signal }: RenderApiOptions) {
		this.#clock = clock;
		this.#signal = signal;
		if (!signal.aborted) {
			signal.addEventListener('abort', () => this.#requested.resolve(), { once: true });
		}
	}

	/** Ask the rendering loop to run; repeated pending requests count as one. */
	request(nodes: Iterable<Node> = []): void {
		for (const node of nodes) {
			for (let current: Node | null = node; current; current = current.parentNode) {
				if (this.#changes.has(current)) break;
				this.#changes.add(current);
			}
		}
		this.#requested.resolve();
	}

	async *[Symbol.asyncIterator](): AsyncGenerator<ReadonlySet<Node>, void, void> {
		while (!this.#signal.aborted) {
			await this.#requested.promise;
			if (this.#signal.aborted) {
				break;
			}

			await this.#clock.next(this.#signal);
			if (this.#signal.aborted) {
				break;
			}

			// Capture the changes that will be part of this frame
			const changes = this.#changes;
			this.#changes = new Set();

			// Collect requests for the next pass before handing control to the loop.
			this.#requested = Promise.withResolvers<void>();

			yield changes;
		}
	}
}
