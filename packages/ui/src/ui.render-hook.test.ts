import { PassThrough, Writable } from 'node:stream';
import { expect, test } from 'vitest';
import { createUI, type RenderFrame } from './ui.ts';

test('extensions share the frame and append bytes in order even under backpressure', async () => {
	const controller = new AbortController();
	const input = new PassThrough();
	const entered = Promise.withResolvers<void>();
	const release = Promise.withResolvers<void>();
	const writes: string[] = [];
	const observed: RenderFrame[] = [];
	const calls: string[] = [];
	let block = true;
	const output = new Writable({
		write(bytes: Buffer, _encoding, done) {
			const chunk = bytes.toString();
			writes.push(chunk);
			if (block && chunk.includes('metadata:')) {
				block = false;
				entered.resolve();
				void release.promise.then(() => done());
			} else done();
		},
	});
	const ui = await createUI({
		input,
		output,
		signal: controller.signal,
		extensions: [
			{
				onRender(frame) {
					calls.push('metadata');
					observed.push(frame);
					const box = frame.document.querySelector('div')!;
					expect(frame.bounds(box)?.width).toBeGreaterThan(0);
					return Buffer.from(`metadata:${box.getAttribute('data-state')}`);
				},
			},
			{
				onRender(frame) {
					calls.push('observe');
					expect(frame).toBe(observed.at(-1));
				},
			},
			{
				onRender() {
					calls.push('footer');
					return Buffer.from('|footer');
				},
			},
		],
	});
	const box = ui.document.createElement('div');
	box.setAttribute('data-state', 'first');
	box.textContent = 'First';
	ui.document.body!.appendChild(box);
	const running = ui.main();
	try {
		await Promise.race([entered.promise, running]);
		box.setAttribute('data-state', 'second');
		box.textContent = 'Second';
		expect(writes.at(-1)).toMatch(/First.*metadata:first\|footer$/s);
		expect(calls).toEqual(['metadata', 'observe', 'footer']);
		release.resolve();
		await expect.poll(() => writes.some((chunk) => chunk.includes('metadata:second'))).toBe(true);
		expect(writes.at(-1)).toMatch(/Second.*metadata:second\|footer$/s);
		expect(calls).toEqual(['metadata', 'observe', 'footer', 'metadata', 'observe', 'footer']);
		expect(observed[1]).not.toBe(observed[0]);
	} finally {
		release.resolve();
		controller.abort();
		await running;
		input.destroy();
		output.destroy();
	}
});

test('a failed extension stops later hooks and restores the terminal without writing a partial frame', async () => {
	const controller = new AbortController();
	const input = new PassThrough();
	const chunks: Buffer[] = [];
	const output = new Writable({
		write(bytes, _encoding, done) {
			chunks.push(Buffer.from(bytes));
			done();
		},
	});
	class DiagnosticError extends Error {}
	const failure = new DiagnosticError('cannot capture diagnostics');
	let ranAfterFailure = false;
	const ui = await createUI({
		input,
		output,
		signal: controller.signal,
		extensions: [
			{ onRender: () => Buffer.from('partial metadata') },
			{
				onRender() {
					throw failure;
				},
			},
			{
				onRender() {
					ranAfterFailure = true;
				},
			},
		],
	});
	ui.document.body!.textContent = 'not written';
	try {
		await expect(ui.main()).rejects.toBe(failure);
		const text = Buffer.concat(chunks).toString();
		expect(ranAfterFailure).toBe(false);
		expect(text).not.toContain('partial metadata');
		expect(text).not.toContain('not written');
		expect(text).toContain('\u001b[?1049l');
	} finally {
		controller.abort();
		input.destroy();
		output.destroy();
	}
});

test('frame bounds include replayed elements and omit inline and removed elements', async () => {
	const controller = new AbortController();
	const input = new PassThrough();
	const output = new PassThrough();
	output.resume();
	const frames: (number | undefined)[] = [];
	const extensions = [
		{
			onRender(frame: RenderFrame) {
				expect(frame.width).toBe(40);
				expect(frame.height).toBe(6);
				expect(frame.bounds(inline)).toBeUndefined();
				frames.push(frame.bounds(kept)?.width);
			},
		},
	];
	const ui = await createUI({
		width: 40,
		height: 6,
		input,
		output,
		signal: controller.signal,
		extensions,
	});
	extensions.length = 0;
	const kept = ui.document.createElement('div');
	const inline = ui.document.createElement('span');
	inline.textContent = 'stable';
	kept.appendChild(inline);
	const sibling = ui.document.createElement('div');
	sibling.textContent = 'one';
	ui.document.body!.appendChild(kept);
	ui.document.body!.appendChild(sibling);
	const running = ui.main();
	try {
		await expect.poll(() => frames.length).toBe(1);
		expect(frames[0]).toBeGreaterThan(0);
		sibling.textContent = 'two';
		await expect.poll(() => frames.length).toBe(2);
		expect(frames[1]).toBe(frames[0]);
		kept.remove();
		await expect.poll(() => frames.length).toBe(3);
		expect(frames[2]).toBeUndefined();
	} finally {
		controller.abort();
		await running;
		input.destroy();
		output.destroy();
	}
});
