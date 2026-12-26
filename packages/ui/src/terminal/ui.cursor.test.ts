import { PassThrough, Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createUI, type UI } from './ui.ts';

/** SGR motion report with no button held, at 0-based cell [x, y]. */
function hover([x, y]: [number, number]): string {
	return `\x1b[<35;${x + 1};${y + 1}M`;
}

/** Pointer shapes set through OSC 22, leaving out the capability probe's query. */
function shapes(writes: string[]): string[] {
	return writes
		.join('')
		.split('\x1b]22;')
		.slice(1)
		.map((rest) => rest.split('\x07')[0]!.split('\x1b')[0]!)
		.filter((shape) => !shape.startsWith('?'));
}

interface Fixture extends Disposable {
	ui: UI;
	io: TestIO;
	controller: AbortController;
	running: Promise<void>;
}

/** A `cursor: pointer` box on row 0, painted before the fixture returns. */
async function setup({ pointerShape }: { pointerShape: boolean }): Promise<Fixture> {
	const io = createIO();
	const controller = new AbortController();
	const ui = await createUI({ ...io, signal: controller.signal });
	const running = ui.main();
	const target = ui.document.createElement('div');
	target.style.cursor = 'pointer';
	target.append('target');
	ui.document.body!.append(target);
	if (pointerShape) {
		// Any reply to the OSC 22 query means the terminal supports pointer shapes.
		io.input.write('\x1b]22;default\x1b\\');
	}
	await expect.poll(() => io.writes.join('')).toContain('target');
	return {
		ui,
		io,
		controller,
		running,
		[Symbol.dispose]() {
			io[Symbol.dispose]();
		},
	};
}

describe('UI pointer shapes', () => {
	it('follows the cursor of the box under the pointer without DOM changes', async () => {
		using fixture = await setup({ pointerShape: true });
		const { io } = fixture;

		io.input.write(hover([1, 0]));
		await expect.poll(() => shapes(io.writes)).toEqual(['pointer']);
		io.input.write(hover([1, 3]));
		await expect.poll(() => shapes(io.writes)).toEqual(['pointer', 'default']);

		fixture.controller.abort();
		await fixture.running;
	});

	it('follows the box under a still pointer after the page shifts under it', async () => {
		using fixture = await setup({ pointerShape: true });
		const { ui, io } = fixture;
		const before = ui.document.createElement('div');
		before.append('row');
		ui.document.body!.prepend(before);
		await expect.poll(() => io.writes.join('')).toContain('row');
		// `row` fills cells 0 to 2 and the pointer box cells 3 to 8.
		io.input.write(hover([7, 0]));
		await expect.poll(() => shapes(io.writes)).toEqual(['pointer']);

		// The pointer box shifts left out from under the pointer, which then moves over the body.
		const frames = io.writes.length;
		before.remove();
		await expect.poll(() => io.writes.length).toBeGreaterThan(frames);
		io.input.write(hover([8, 0]));
		await expect.poll(() => shapes(io.writes).at(-1)).toBe('default');

		fixture.controller.abort();
		await fixture.running;
	});

	it('restores the default shape when the UI ends over a pointer box', async () => {
		using fixture = await setup({ pointerShape: true });
		const { io } = fixture;
		io.input.write(hover([1, 0]));
		await expect.poll(() => shapes(io.writes)).toEqual(['pointer']);

		fixture.controller.abort();
		await fixture.running;

		expect(shapes(io.writes)).toEqual(['pointer', 'default']);
	});

	it('sends no shapes when the terminal does not report support', async () => {
		using fixture = await setup({ pointerShape: false });
		const { io } = fixture;
		// Entering the box changes its :hover state, which repaints; settle that first.
		io.input.write(hover([0, 0]));
		await new Promise((resolve) => setTimeout(resolve, 50));
		const frames = io.writes.length;

		io.input.write(hover([1, 0]));
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(shapes(io.writes)).toEqual([]);
		// Without support, motion within a box does not paint frames.
		expect(io.writes.length).toBe(frames);
		fixture.controller.abort();
		await fixture.running;
	});
});

interface TestIO extends Disposable {
	input: PassThrough;
	output: Writable;
	width: number;
	height: number;
	writes: string[];
}

function createIO(): TestIO {
	const writes: string[] = [];
	const input = new PassThrough();
	const output = new Writable({
		write(bytes: Buffer, _encoding, complete) {
			writes.push(bytes.toString('latin1'));
			complete();
		},
	});
	return {
		input,
		output,
		width: 20,
		height: 4,
		writes,
		[Symbol.dispose]() {
			input.destroy();
			output.destroy();
		},
	};
}
