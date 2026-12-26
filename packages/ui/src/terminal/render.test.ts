import { describe, expect, test, vi } from 'vitest';
import { createHTMLDocument, type Element, type Node } from '../dom.ts';
import { asap, type FrameClock } from './frame-clock.ts';
import { RenderApi } from './render.ts';

describe('RenderApi', () => {
	test('coalesces changed nodes and their ancestors into a fresh set for each frame', async () => {
		using fixture = setup();
		const { renderer, iterator } = fixture;
		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		const root = document.body!;
		const ancestors = [root, document.documentElement!, document];
		await iterator.next();
		const branch = document.createElement('div');
		const text = document.createTextNode('before');
		branch.appendChild(text);
		root.appendChild(branch);
		text.data = 'after';

		const first = await iterator.next();
		expect(first.value).toEqual(new Set([text, branch, ...ancestors]));
		const next = iterator.next();
		await expectPending(next);
		text.data = 'again';
		expect((await next).value).toEqual(new Set([text, branch, ...ancestors]));
		const sibling = document.createElement('div');
		root.appendChild(sibling);
		expect((await iterator.next()).value).toEqual(new Set([sibling, ...ancestors]));
		expect(first.value).toEqual(new Set([text, branch, ...ancestors]));
	});

	test('invalidates both ancestor chains when an element moves and its old parent on removal', async () => {
		using fixture = setup();
		const { renderer, iterator } = fixture;
		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		const root = document.body!;
		const ancestors = [root, document.documentElement!, document];
		const left = document.createElement('div');
		const right = document.createElement('div');
		const child = document.createElement('span');
		root.appendChild(left);
		root.appendChild(right);
		left.appendChild(child);
		await iterator.next();

		right.appendChild(child);
		expect((await iterator.next()).value).toEqual(new Set([left, right, child, ...ancestors]));
		expect(left.childNodes).toEqual([]);
		expect(child.parentNode).toBe(right);

		right.removeChild(child);
		expect((await iterator.next()).value).toEqual(new Set([right, ...ancestors]));
		expect(child.parentNode).toBeNull();
	});

	test('invalidates the new ancestry when inserting a fragment with already-dirty children', async () => {
		using fixture = setup();
		const { renderer, iterator } = fixture;
		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		await iterator.next();
		const fragment = document.createDocumentFragment();
		const child = document.createElement('div');
		const text = document.createTextNode('added');
		child.appendChild(text);
		fragment.appendChild(child);
		document.body!.appendChild(fragment);

		expect((await iterator.next()).value).toEqual(
			new Set([text, child, fragment, document.body!, document.documentElement!, document]),
		);
		expect(fragment.childNodes).toEqual([]);
		expect(child.parentNode).toBe(document.body);
	});

	test.each([
		['attribute update', (element: Element) => element.setAttribute('title', 'after')],
		[
			'attribute value update',
			(element: Element) => {
				element.getAttributeNode('title')!.value = 'after';
			},
		],
		['attribute removal', (element: Element) => element.removeAttribute('title')],
		[
			'style property update',
			(element: Element) => {
				element.style.color = 'blue';
			},
		],
		['style attribute update', (element: Element) => element.setAttribute('style', 'color: blue')],
		['style attribute removal', (element: Element) => element.removeAttribute('style')],
	])('invalidates the owning element and its ancestors after %s', async (_, mutate) => {
		using fixture = setup();
		const { renderer, iterator } = fixture;
		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		const element = document.createElement('div');
		document.body!.appendChild(element);
		element.setAttribute('title', 'before');
		element.setAttribute('style', 'color: red');
		await iterator.next();

		mutate(element);
		expect((await iterator.next()).value).toEqual(
			new Set([element, document.body!, document.documentElement!, document]),
		);
	});

	test('waits while clean and yields a change set when requested', async () => {
		using fixture = setup();
		const { renderer, iterator } = fixture;
		const pending = iterator.next();

		await expectPending(pending);
		renderer.request();

		await expect(pending).resolves.toEqual({ done: false, value: new Set() });
	});

	test('coalesces requests made before delivery without leaving an extra iteration', async () => {
		using fixture = setup();
		const { controller, renderer, iterator } = fixture;
		renderer.request();
		renderer.request();
		renderer.request();

		await expect(iterator.next()).resolves.toEqual({ done: false, value: new Set() });
		const pending = iterator.next();
		await expectPending(pending);
		controller.abort();

		await expect(pending).resolves.toEqual({ done: true, value: undefined });
	});

	test('waits for a requested frame and includes changes made before the clock arrives', async () => {
		const frame = Promise.withResolvers<number>();
		const clock = { next: vi.fn(() => frame.promise) };
		using fixture = setup(clock);
		const { renderer, iterator } = fixture;
		const pending = iterator.next();
		await expectPending(pending);
		expect(clock.next).not.toHaveBeenCalled();

		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		await expectPending(pending);
		expect(clock.next).toHaveBeenCalledExactlyOnceWith(fixture.controller.signal, {
			requestedAt: expect.any(Number),
		});

		const text = document.createTextNode('during frame wait');
		document.body!.appendChild(text);
		frame.resolve(10);
		await expect(pending).resolves.toEqual({
			done: false,
			value: new Set([
				document.doctype!,
				document.head!,
				text,
				document.body!,
				document.documentElement!,
				document,
			]),
		});

		const next = iterator.next();
		await expectPending(next);
		expect(clock.next).toHaveBeenCalledTimes(1);
		fixture.controller.abort();
		await expect(next).resolves.toEqual({ done: true, value: undefined });
	});

	test('tells the clock when the pending frame was first asked for', async () => {
		let now = 100;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const clock = { next: vi.fn(asap().next) };
		using fixture = setup(clock);
		const { renderer, iterator } = fixture;

		renderer.request();
		now = 150;
		renderer.request();
		await iterator.next();
		expect(clock.next).toHaveBeenLastCalledWith(fixture.controller.signal, { requestedAt: 100 });

		// An animation frame asked for during a frame counts from then, however late the loop gets back.
		now = 160;
		renderer.requestAnimationFrame(() => {});
		now = 400;
		await iterator.next();
		expect(clock.next).toHaveBeenLastCalledWith(fixture.controller.signal, { requestedAt: 160 });
		vi.restoreAllMocks();
	});

	test('retains one follow-up request while the consumer awaits slow output', async () => {
		const clock = { next: vi.fn(asap().next) };
		using fixture = setup(clock);
		const { controller, renderer, iterator } = fixture;
		const output = Promise.withResolvers<void>();
		let iterations = 0;
		const consuming = (async () => {
			for await (const _ of iterator) {
				iterations++;
				// Stop an unexpected extra iteration so a regression cannot spin forever.
				if (iterations > 2) break;
				if (iterations === 1) await output.promise;
			}
		})();

		try {
			renderer.request();
			await nextTurn();
			expect(iterations).toBe(1);
			expect(clock.next).toHaveBeenCalledTimes(1);

			renderer.request();
			renderer.request();
			renderer.request();
			await nextTurn();
			expect(iterations).toBe(1);
			expect(clock.next).toHaveBeenCalledTimes(1);

			output.resolve();
			await nextTurn();
			expect(iterations).toBe(2);
			expect(clock.next).toHaveBeenCalledTimes(2);
		} finally {
			controller.abort();
			output.resolve();
			await consuming;
		}
	});

	test('includes callback mutations in the current frame without requesting another frame', async () => {
		const clock = { next: vi.fn(asap().next) };
		using fixture = setup(clock);
		const { controller, renderer, iterator } = fixture;
		const document = createHTMLDocument((nodes) => renderer.request(nodes));
		const text = document.createTextNode('before');
		document.body!.appendChild(text);
		await iterator.next();

		renderer.requestAnimationFrame(() => {
			text.data = 'after';
		});
		await expect(iterator.next()).resolves.toEqual({
			done: false,
			value: new Set([text, document.body!, document.documentElement!, document]),
		});
		expect(text.data).toBe('after');

		const next = iterator.next();
		await expectPending(next);
		expect(clock.next).toHaveBeenCalledTimes(2);
		controller.abort();
		await expect(next).resolves.toEqual({ done: true, value: undefined });
	});

	test('passes the frame clock timestamp to animation callbacks', async () => {
		using fixture = setup({ next: async () => 12 });
		const { renderer, iterator } = fixture;
		const callback = vi.fn();
		renderer.requestAnimationFrame(callback);

		await iterator.next();
		expect(callback).toHaveBeenCalledExactlyOnceWith(12);
	});

	test('abort ends a waiting iterator and later requests cannot restart it', async () => {
		const clock = { next: vi.fn(asap().next) };
		using fixture = setup(clock);
		const { controller, renderer, iterator } = fixture;
		const pending = iterator.next();
		controller.abort();

		await expect(pending).resolves.toEqual({ done: true, value: undefined });
		renderer.request();
		await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
		expect(clock.next).not.toHaveBeenCalled();
	});

	test('abort while waiting for the clock ends iteration without running queued callbacks', async () => {
		const clock = {
			next: vi.fn((signal: AbortSignal) => {
				const frame = Promise.withResolvers<number>();
				signal.addEventListener('abort', () => frame.resolve(0), { once: true });
				return frame.promise;
			}),
		};
		using fixture = setup(clock);
		const { controller, renderer, iterator } = fixture;
		const callback = vi.fn();
		renderer.requestAnimationFrame(callback);
		const pending = iterator.next();
		await expectPending(pending);
		expect(clock.next).toHaveBeenCalledExactlyOnceWith(controller.signal, {
			requestedAt: expect.any(Number),
		});

		controller.abort();
		await expect(pending).resolves.toEqual({ done: true, value: undefined });
		expect(callback).not.toHaveBeenCalled();
	});

	test('propagates failures from the frame clock', async () => {
		const failure = new Error('frame clock failed');
		using fixture = setup({ next: () => Promise.reject(failure) });
		fixture.renderer.request();

		await expect(fixture.iterator.next()).rejects.toBe(failure);
	});

	test('an already-aborted signal ignores requests before iteration', async () => {
		const controller = new AbortController();
		controller.abort();
		const renderer = new RenderApi({ signal: controller.signal, clock: asap() });
		const iterator = renderer[Symbol.asyncIterator]();
		renderer.request();

		await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
		renderer.request();
		await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
	});

	test.each(['before iteration', 'while waiting'] as const)(
		'abort discards a pending request %s',
		async (phase) => {
			using fixture = setup();
			const { controller, renderer, iterator } = fixture;
			const pending = phase === 'while waiting' ? iterator.next() : undefined;
			renderer.request();
			controller.abort();
			renderer.request();

			await expect(pending ?? iterator.next()).resolves.toEqual({ done: true, value: undefined });
		},
	);
});

function setup(clock: FrameClock = asap()): {
	controller: AbortController;
	renderer: RenderApi;
	iterator: AsyncGenerator<ReadonlySet<Node>, void, void>;
	[Symbol.dispose](): void;
} {
	const controller = new AbortController();
	const renderer = new RenderApi({ signal: controller.signal, clock });
	const iterator = renderer[Symbol.asyncIterator]();
	return {
		controller,
		renderer,
		iterator,
		[Symbol.dispose]() {
			controller.abort();
		},
	};
}

async function expectPending<T>(result: PromiseLike<T>): Promise<void> {
	let settled = false;
	void result.then(
		() => {
			settled = true;
		},
		() => {
			settled = true;
		},
	);

	await nextTurn();
	expect(settled).toBe(false);
}

// Drain promise continuations without sleeping for a wall-clock duration.
function nextTurn(): Promise<void> {
	return new Promise((resolve) => setImmediate(resolve));
}
