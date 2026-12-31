import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../test/ui.ts';
import type { Element, HTMLButtonElement, HTMLElement } from '../dom.ts';
import type { MouseEvent, PointerEvent, WheelEvent } from '../events/ui-events.ts';

/** SGR mouse report at cell [x, y], 0-based. Releases end in `m`, everything else in `M`. */
function sgr(code: number, [x, y, release]: [number, number, 'release'?]): string {
	return `\x1b[<${code};${x + 1};${y + 1}${release ? 'm' : 'M'}`;
}

const LEFT = 0;
const RIGHT = 2;
const MOTION = 32;
const NO_BUTTON = 3;
const WHEEL_UP = 64;
const WHEEL_DOWN = 65;

interface Fixture extends TestUI {
	first: Element;
	second: Element;
	events: string[];
	send(...reports: string[]): void;
	settled(): Promise<void>;
}

/** Two stacked rows: `first` on row 0 and `second` on row 1, inside a column body. */
async function setup({ mouse }: { mouse?: boolean } = {}): Promise<Fixture> {
	const ui = await createTestUI({ cols: 20, rows: 4, mouse });
	const { document, terminal } = ui;
	const body = document.body!;
	body.style.flexDirection = 'column';
	const first = document.createElement('div');
	first.id = 'first';
	first.append('first');
	const second = document.createElement('div');
	second.id = 'second';
	second.append('second');
	body.append(first, second);
	await expect.poll(() => terminal.screen.getLines()[1]?.trimEnd()).toBe('second');

	const events: string[] = [];
	return {
		...ui,
		first,
		second,
		events,
		send(...reports) {
			terminal.type(reports.join(''));
		},
		// Input is read asynchronously; a marker key shows every earlier report was handled.
		async settled() {
			let seen = false;
			const mark = (): void => {
				seen = true;
			};
			document.addEventListener('keydown', mark, { once: true });
			terminal.press('F12');
			await expect.poll(() => seen).toBe(true);
		},
	};
}

function record(events: string[], { target, types }: { target: Element; types: string[] }): void {
	for (const type of types) {
		target.addEventListener(type, (event) => {
			const mouse = event as MouseEvent;
			const where =
				(event.currentTarget as Element).id || (event.currentTarget as Element).localName;
			events.push(`${type}@${where}:${mouse.button}/${mouse.buttons}`);
		});
	}
}

describe('UI pointer input', () => {
	it('dispatches a click sequence to the box under the pointer', async () => {
		await using ui = await setup();
		const received: Event[] = [];
		for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
			ui.document.addEventListener(type, (event) => received.push(event));
		}

		ui.send(sgr(LEFT, [2, 1]), sgr(LEFT, [2, 1, 'release']));
		await ui.settled();

		expect(received.map((event) => event.type)).toEqual([
			'pointerdown',
			'mousedown',
			'pointerup',
			'mouseup',
			'click',
		]);
		for (const event of received) {
			const mouse = event as PointerEvent;
			expect(event.target).toBe(ui.second);
			expect(event.isTrusted).toBe(true);
			// The centre of column 2, row 1, in CSS px.
			expect([mouse.clientX, mouse.clientY]).toEqual([20, 24]);
		}
		const [down, , up, , click] = received as PointerEvent[];
		expect([down!.button, down!.buttons, down!.pointerType, down!.isPrimary]).toEqual([
			0,
			1,
			'mouse',
			true,
		]);
		expect([up!.buttons, click!.detail]).toEqual([0, 1]);
		expect(click!.constructor.name).toBe('PointerEvent');
	});

	it('clicks the nearest common ancestor when press and release land on different boxes', async () => {
		await using ui = await setup();
		const clicks: EventTarget[] = [];
		ui.document.addEventListener('click', (event) => clicks.push(event.target!));

		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 1, 'release']));
		await ui.settled();

		expect(clicks).toEqual([ui.document.body]);
	});

	it('uses auxclick for buttons other than the primary one', async () => {
		await using ui = await setup();
		record(ui.events, { target: ui.first, types: ['mousedown', 'mouseup', 'click', 'auxclick'] });

		ui.send(sgr(RIGHT, [0, 0]), sgr(RIGHT, [0, 0, 'release']));
		await ui.settled();

		expect(ui.events).toEqual(['mousedown@first:2/2', 'mouseup@first:2/0', 'auxclick@first:2/0']);
	});

	it('focuses the nearest focusable ancestor on mousedown and clears focus elsewhere', async () => {
		await using ui = await setup();
		const button = ui.document.createElement('button') as HTMLButtonElement;
		button.append('ok');
		ui.first.textContent = '';
		ui.first.append(button);
		await expect.poll(() => ui.terminal.screen.getLines()[0]?.trimEnd()).toBe(' ok');

		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 0, 'release']));
		await ui.settled();
		expect(ui.document.activeElement).toBe(button);

		ui.send(sgr(LEFT, [0, 1]), sgr(LEFT, [0, 1, 'release']));
		await ui.settled();
		expect(ui.document.activeElement).toBe(ui.document.body);
	});

	it('indicates focus from the keyboard, or from a pointer only where text is typed', async () => {
		await using ui = await setup();
		const button = ui.document.createElement('button') as HTMLButtonElement;
		button.append('ok');
		ui.first.textContent = '';
		ui.first.append(button);
		// Editable text takes typed input, as a text field does.
		const field = ui.second as HTMLElement;
		field.setAttribute('contenteditable', '');
		await expect.poll(() => ui.terminal.screen.getLines()[0]?.trim()).toBe('ok');
		const focused = (): string | undefined => ui.document.activeElement?.localName;
		const visible = (): boolean => ui.document.activeElement!.matches(':focus-visible');

		// Before any interaction, scripted focus is indicated.
		button.focus();
		expect(visible()).toBe(true);

		// A click focuses a button without indicating it, and scripted focus follows the pointer.
		ui.send(sgr(LEFT, [1, 1]), sgr(LEFT, [1, 1, 'release']));
		await expect.poll(focused).toBe('div');
		expect(visible()).toBe(true);
		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 0, 'release']));
		await expect.poll(focused).toBe('button');
		expect(visible()).toBe(false);
		field.focus();
		expect(visible()).toBe(true);
		button.focus();
		expect(visible()).toBe(false);
		expect(button.matches(':focus')).toBe(true);

		// A key press indicates the focus in place, and focus it moves.
		ui.terminal.press('Tab');
		await expect.poll(focused).toBe('div');
		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 0, 'release']));
		await expect.poll(focused).toBe('button');
		expect(visible()).toBe(false);
		ui.terminal.press('x');
		await expect.poll(visible).toBe(true);
	});

	it('keeps focus when mousedown is canceled', async () => {
		await using ui = await setup();
		const button = ui.document.createElement('button') as HTMLButtonElement;
		button.append('ok');
		ui.first.textContent = '';
		ui.first.append(button);
		await expect.poll(() => ui.terminal.screen.getLines()[0]?.trimEnd()).toBe(' ok');
		ui.second.addEventListener('mousedown', (event) => event.preventDefault());

		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 0, 'release']));
		await ui.settled();
		ui.send(sgr(LEFT, [0, 1]), sgr(LEFT, [0, 1, 'release']));
		await ui.settled();

		expect(ui.document.activeElement).toBe(button);
	});

	it('suppresses mouse events after a canceled pointerdown but still clicks', async () => {
		await using ui = await setup();
		record(ui.events, {
			target: ui.first,
			types: ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'],
		});
		ui.first.addEventListener('pointerdown', (event) => event.preventDefault());

		ui.send(sgr(LEFT, [0, 0]), sgr(LEFT, [0, 0, 'release']));
		await ui.settled();

		expect(ui.events).toEqual(['pointerdown@first:0/1', 'pointerup@first:0/0', 'click@first:0/0']);
	});

	// Boundary pointer events carry button -1, since no button changed.
	it('fires boundary events as the pointer moves between boxes', async () => {
		await using ui = await setup();
		const types = [
			'pointerover',
			'pointerout',
			'pointerenter',
			'pointerleave',
			'mouseover',
			'mouseout',
		];
		record(ui.events, { target: ui.first, types });
		record(ui.events, { target: ui.second, types });
		const related: (EventTarget | null)[] = [];
		ui.second.addEventListener('pointerover', (event) =>
			related.push((event as PointerEvent).relatedTarget),
		);

		ui.send(sgr(MOTION + NO_BUTTON, [0, 0]), sgr(MOTION + NO_BUTTON, [0, 1]));
		await ui.settled();

		expect(ui.events).toEqual([
			'pointerover@first:-1/0',
			'pointerenter@first:-1/0',
			'mouseover@first:0/0',
			'pointerout@first:-1/0',
			'pointerleave@first:-1/0',
			'pointerover@second:-1/0',
			'pointerenter@second:-1/0',
			'mouseout@first:0/0',
			'mouseover@second:0/0',
		]);
		expect(related).toEqual([ui.first]);
	});

	it('reports held buttons during a drag', async () => {
		await using ui = await setup();
		const moves: [number, number][] = [];
		ui.document.addEventListener('pointermove', (event) => {
			const pointer = event as PointerEvent;
			moves.push([pointer.button, pointer.buttons]);
		});

		ui.send(sgr(MOTION + NO_BUTTON, [0, 0]), sgr(LEFT, [0, 0]), sgr(MOTION + LEFT, [1, 0]));
		ui.send(sgr(LEFT, [1, 0, 'release']), sgr(MOTION + NO_BUTTON, [2, 0]));
		await ui.settled();

		expect(moves).toEqual([
			[-1, 0],
			[-1, 1],
			[-1, 0],
		]);
	});

	it('dispatches wheel ticks as line deltas', async () => {
		await using ui = await setup();
		const deltas: [EventTarget | null, number, number][] = [];
		ui.document.addEventListener('wheel', (event) => {
			const wheel = event as WheelEvent;
			deltas.push([event.target, wheel.deltaY, wheel.deltaMode]);
		});

		ui.send(sgr(WHEEL_UP, [0, 1]), sgr(WHEEL_DOWN, [0, 1]));
		await ui.settled();

		expect(deltas).toEqual([
			[ui.second, -1, 1],
			[ui.second, 1, 1],
		]);
	});

	it('targets the box around inline text', async () => {
		await using ui = await setup();
		const span = ui.document.createElement('span');
		span.append('inline');
		ui.first.textContent = '';
		ui.first.append(span);
		await expect.poll(() => ui.terminal.screen.getLines()[0]?.trimEnd()).toBe('inline');
		const targets: EventTarget[] = [];
		ui.document.addEventListener('click', (event) => targets.push(event.target!));

		ui.send(sgr(LEFT, [1, 0]), sgr(LEFT, [1, 0, 'release']));
		await ui.settled();

		// Inline elements are laid out as text runs without boxes of their own.
		expect(targets).toEqual([ui.first]);
	});

	it('ignores mouse reports with mouse: false', async () => {
		await using ui = await setup({ mouse: false });
		const received: string[] = [];
		for (const type of ['pointerdown', 'mousedown', 'click']) {
			ui.document.addEventListener(type, (event) => received.push(event.type));
		}

		ui.send(sgr(LEFT, [2, 1]), sgr(LEFT, [2, 1, 'release']));
		await ui.settled();

		expect(received).toEqual([]);
	});
});
