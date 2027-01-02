import type { Node } from '../dom.ts';
import type { FrameClock } from './frame-clock.ts';

export interface RenderApiOptions {
	clock: FrameClock;
	signal: AbortSignal;
	/**
	 * Runs at the start of each frame, with its time, before the animation frame callbacks: where a document moves its
	 * animations to the frame's time and sends their events.
	 */
	update?: (timestamp: number) => Promise<void> | undefined | void;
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
	#callbacks = new Map<number, (timestamp: number) => void>();
	#callbackIds = 0;
	/** When the pending frame was first asked for, so the clock can tell whether it is late. */
	#requestedAt: number | undefined = undefined;
	#timestamp = Number.NaN;
	#update: RenderApiOptions['update'];

	constructor({ clock, signal, update }: RenderApiOptions) {
		this.#clock = clock;
		this.#update = update;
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
		this.#requestedAt ??= performance.now();
		this.#requested.resolve();
	}

	requestAnimationFrame(callback: (timestamp: number) => void): number {
		const id = ++this.#callbackIds;
		this.#callbacks.set(id, callback);
		this.#requestedAt ??= performance.now();
		this.#requested.resolve();
		return id;
	}

	/** The current frame's time, which its animation frame callbacks were given; `NaN` before the first frame. */
	get timestamp(): number {
		return this.#timestamp;
	}

	cancelAnimationFrame(id: number): void {
		this.#callbacks.delete(id);
	}

	async *[Symbol.asyncIterator](): AsyncGenerator<ReadonlySet<Node>, void, void> {
		while (!this.#signal.aborted) {
			await this.#requested.promise;
			if (this.#signal.aborted) {
				break;
			}

			const timestamp = await this.#clock.next(this.#signal, { requestedAt: this.#requestedAt });

			if (this.#signal.aborted) {
				break;
			}

			this.#timestamp = timestamp;

			// This frame serves every request so far; the next one counts from the first after this.
			this.#requestedAt = undefined;

			const errors: unknown[] = [];
			try {
				const updating = this.#update?.(timestamp);
				if (updating) {
					await updating;
				}
			} catch (error) {
				errors.push(error);
			}
			if (this.#signal.aborted) {
				break;
			}

			// Collect callbacks to run in this frame.
			const ids = [...this.#callbacks.keys()];

			for (const id of ids) {
				const callback = this.#callbacks.get(id);
				if (!callback) {
					continue;
				}
				this.#callbacks.delete(id);
				try {
					callback(timestamp);
				} catch (error) {
					// TODO: yield { errors, changes } for the frame
					errors.push(error);
				}
			}

			// Capture the changes that will be part of this frame
			const changes = this.#changes;
			this.#changes = new Set();

			// Schedule the next frame if any callbacks were added during this frame.
			this.#requested = Promise.withResolvers<void>();
			if (this.#callbacks.size > 0) {
				this.#requested.resolve();
			}

			yield changes;
		}
	}
}

export interface RequestAnimationFrame {
	requestAnimationFrame: (callback: RequestAnimationFrameCallback) => number;
	cancelAnimationFrame: (id: number) => void;
}

export interface RequestAnimationFrameCallback {
	(timestamp: number): void;
}
