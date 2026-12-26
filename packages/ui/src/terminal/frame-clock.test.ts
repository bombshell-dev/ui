import { getEventListeners } from 'node:events';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { asap, fps } from './frame-clock.ts';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('fps', () => {
	test('waits on stable boundaries only when a frame is requested', async () => {
		await vi.advanceTimersByTimeAsync(100);
		const clock = fps(50);
		const { signal } = new AbortController();
		expect(vi.getTimerCount()).toBe(0);

		await vi.advanceTimersByTimeAsync(7);
		const first = clock.next(signal);
		const delivered = vi.fn();
		void first.then(delivered);
		expect(vi.getTimerCount()).toBe(1);

		await vi.advanceTimersByTimeAsync(12);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(first).resolves.toBe(120);
		expect(vi.getTimerCount()).toBe(0);
		expect(getEventListeners(signal, 'abort')).toHaveLength(0);

		await vi.advanceTimersByTimeAsync(13);
		const second = clock.next(signal);
		await vi.advanceTimersByTimeAsync(7);
		await expect(second).resolves.toBe(140);
		expect(vi.getTimerCount()).toBe(0);

		// Slow rendering skips elapsed boundaries instead of queuing old ticks.
		await vi.advanceTimersByTimeAsync(55);
		expect(vi.getTimerCount()).toBe(0);
		const third = clock.next(signal);
		await vi.advanceTimersByTimeAsync(5);
		await expect(third).resolves.toBe(200);
		expect(vi.getTimerCount()).toBe(0);
	});

	test('at 50 fps a request on the 20 ms boundary waits until 40 ms', async () => {
		const clock = fps(50);
		await vi.advanceTimersByTimeAsync(20);
		const frame = clock.next(new AbortController().signal);
		const delivered = vi.fn();
		void frame.then(delivered);

		await vi.advanceTimersByTimeAsync(19);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(40);
	});

	test('at 60 fps a request on the 50 ms boundary waits until 67 ms', async () => {
		const clock = fps(60);
		await vi.advanceTimersByTimeAsync(50);
		const frame = clock.next(new AbortController().signal);
		const delivered = vi.fn();
		void frame.then(delivered);

		await vi.advanceTimersByTimeAsync(16);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(67);
	});

	test('delivers at once when the boundary after the request passed while the loop was busy', async () => {
		const clock = fps(50);
		const { signal } = new AbortController();
		await vi.advanceTimersByTimeAsync(5);
		const requestedAt = performance.now();

		// Program code held the event loop from 5 ms to 47 ms, past the 20 and 40 ms boundaries.
		await vi.advanceTimersByTimeAsync(42);
		await expect(clock.next(signal, { requestedAt })).resolves.toBe(47);
		expect(vi.getTimerCount()).toBe(0);

		// That frame took the 40 ms slot, so the next waits for 60 ms rather than following at once.
		const next = clock.next(signal, { requestedAt: performance.now() });
		const delivered = vi.fn();
		void next.then(delivered);
		await vi.advanceTimersByTimeAsync(12);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(next).resolves.toBe(60);
	});

	test('back-to-back late frames leave the event loop a turn between them', async () => {
		let now = 5;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = fps(50);
		const { signal } = new AbortController();

		// Each frame takes longer than a period, so every one is late when the next is asked for.
		now = 47;
		await expect(clock.next(signal, { requestedAt: 5 })).resolves.toBe(47);

		now = 95;
		const second = clock.next(signal, { requestedAt: 50 });
		const delivered = vi.fn();
		void second.then(delivered);
		await Promise.resolve();
		await Promise.resolve();
		expect(delivered).not.toHaveBeenCalled();
		await nextTurn();
		await expect(second).resolves.toBe(95);
		expect(getEventListeners(signal, 'abort')).toHaveLength(0);

		// Once the loop has had its turn, the next late frame goes at once again.
		await nextTurn();
		now = 143;
		await expect(clock.next(signal, { requestedAt: 100 })).resolves.toBe(143);
	});

	test('abort releases a late frame waiting for its turn', async () => {
		let now = 5;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = fps(50);
		now = 47;
		await clock.next(new AbortController().signal, { requestedAt: 5 });

		const controller = new AbortController();
		now = 95;
		const frame = clock.next(controller.signal, { requestedAt: 50 });
		controller.abort();
		await expect(frame).resolves.toBe(95);
		expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
	});

	test('a request whose boundary is still ahead waits for it', async () => {
		const clock = fps(50);
		await vi.advanceTimersByTimeAsync(5);
		const requestedAt = performance.now();
		await vi.advanceTimersByTimeAsync(7);
		const frame = clock.next(new AbortController().signal, { requestedAt });
		const delivered = vi.fn();
		void frame.then(delivered);

		await vi.advanceTimersByTimeAsync(7);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(20);
	});

	test('a request time after now counts from now', async () => {
		const clock = fps(50);
		await vi.advanceTimersByTimeAsync(5);
		const frame = clock.next(new AbortController().signal, { requestedAt: 30 });

		await vi.advanceTimersByTimeAsync(15);
		await expect(frame).resolves.toBe(20);
	});

	test('reports the current time when timer delivery is late', async () => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = fps(50);
		const { signal } = new AbortController();
		const late = clock.next(signal);

		now = 75;
		await vi.advanceTimersByTimeAsync(20);
		await expect(late).resolves.toBe(75);
	});

	test('does not deliver before a fractional boundary', async () => {
		const clock = fps(60);
		const frame = clock.next(new AbortController().signal);
		const delivered = vi.fn();
		void frame.then(delivered);

		await vi.advanceTimersByTimeAsync(16);
		expect(delivered).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(17);
	});

	test('an early timer wakeup at 144 fps waits for the frame boundary', async () => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = fps(144);
		const frame = clock.next(new AbortController().signal);
		const delivered = vi.fn();
		void frame.then(delivered);

		// The 7 ms timer fires while the clock is still short of the 6.944 ms boundary.
		now = 6.8;
		await vi.advanceTimersByTimeAsync(7);
		expect(delivered).not.toHaveBeenCalled();

		now = 7.8;
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(7.8);
	});

	test('at 120 fps a request on the 125 ms boundary retries until frame 16 arrives', async () => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = fps(120);
		now = 125;
		const frame = clock.next(new AbortController().signal);
		const delivered = vi.fn();
		void frame.then(delivered);

		// The first timer wakes just before frame 16 at 133⅓ ms.
		now = 133.2;
		await vi.advanceTimersByTimeAsync(9);
		expect(delivered).not.toHaveBeenCalled();

		now = 133.4;
		await vi.advanceTimersByTimeAsync(1);
		await expect(frame).resolves.toBe(133.4);
	});

	test('abort releases the wait and its resources without ending the clock', async () => {
		const clock = fps(50);
		const controller = new AbortController();
		const frame = clock.next(controller.signal);
		await vi.advanceTimersByTimeAsync(7);
		controller.abort();

		await expect(frame).resolves.toBe(7);
		expect(vi.getTimerCount()).toBe(0);
		expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);

		const next = clock.next(new AbortController().signal);
		await vi.advanceTimersByTimeAsync(13);
		await expect(next).resolves.toBe(20);
		expect(vi.getTimerCount()).toBe(0);
	});

	test('an already-aborted signal returns immediately without installing a timer or listener', async () => {
		const clock = fps(50);
		const signal = AbortSignal.abort();
		await vi.advanceTimersByTimeAsync(7);

		await expect(clock.next(signal)).resolves.toBe(7);
		expect(vi.getTimerCount()).toBe(0);
		expect(getEventListeners(signal, 'abort')).toHaveLength(0);
	});

	test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
		'rejects unusable frame rate %s',
		(rate) => {
			expect(() => fps(rate)).toThrow(RangeError);
			expect(vi.getTimerCount()).toBe(0);
		},
	);

	test('rejects a frame period that exceeds the maximum timer delay', () => {
		const maxDelay = 2_147_483_647;
		expect(() => fps(1000 / maxDelay)).not.toThrow();
		expect(() => fps(1000 / (maxDelay + 1))).toThrow(RangeError);
		expect(() => fps(1e-7)).toThrow(RangeError);
	});

	test('schedules the maximum frame period from a fractional clock origin', async () => {
		const maxDelay = 2_147_483_647;
		vi.spyOn(performance, 'now').mockReturnValue(100.004);
		const schedule = vi.spyOn(globalThis, 'setTimeout');
		const controller = new AbortController();
		const frame = fps(1000 / maxDelay).next(controller.signal);

		expect(schedule).toHaveBeenCalledWith(expect.any(Function), maxDelay);
		controller.abort();
		await frame;
	});

	test('still delivers after the elapsed frame count exceeds number precision', async () => {
		const clock = fps(Number.MAX_VALUE);
		await vi.advanceTimersByTimeAsync(2000);
		const delivered = vi.fn();
		void clock.next(new AbortController().signal).then(delivered);

		await vi.advanceTimersByTimeAsync(1);
		expect(delivered).toHaveBeenCalledOnce();
	});
});

describe('asap', () => {
	test('returns the current time on each request without scheduling a timer', async () => {
		const clock = asap();
		const { signal } = new AbortController();
		await expect(clock.next(signal)).resolves.toBe(0);
		await vi.advanceTimersByTimeAsync(7);
		await expect(clock.next(signal)).resolves.toBe(7);
		expect(vi.getTimerCount()).toBe(0);
	});
});

function nextTurn(): Promise<void> {
	return new Promise((resolve) => setImmediate(resolve));
}
