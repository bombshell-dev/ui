import { createUI } from '@clack/ui';
import { PassThrough, Writable } from 'node:stream';

export const rows = 100;

/** Mount a tree with `mount`, then resolve once its first frame has been written. */
export async function renderFirstFrame(mount) {
	const controller = new AbortController();
	const firstFrame = Promise.withResolvers();
	let writes = 0;
	const output = new Writable({
		write(_chunk, _encoding, callback) {
			// The first write is terminal setup; the second is the first rendered frame.
			if (++writes === 2) firstFrame.resolve();
			callback();
		},
	});
	const ui = await createUI({ input: new PassThrough(), output, signal: controller.signal });
	mount(ui.document);
	const running = ui.main();
	await firstFrame.promise;
	controller.abort();
	await running;
}
