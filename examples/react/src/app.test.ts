import { describe, expect, it } from 'vitest';
import { createTestUI, type TestUI } from '../../../packages/ui/test/ui.ts';
import type { HTMLInputElement, HTMLSelectElement } from '@clack/ui';
import type { AppProps } from './app.ts';

const props: AppProps = {
	tasks: [
		{ id: 1, text: 'render with react', done: true },
		{ id: 2, text: 'type into an input', done: false },
	],
	notes: 'hello',
};

async function setup(initial: AppProps = props) {
	const ui = await createTestUI({ cols: 40, rows: 10 });
	const shims = ui.applyShims(globalThis);
	// The app reads the globals as it loads, so it is imported after they point at this UI.
	const { mount } = await import('./app.ts');
	const { document } = ui;
	const root = document.createElement('div');
	document.documentElement!.appendChild(root);
	const unmount = mount(root, initial);

	return {
		...ui,
		root,
		unmount,
		lines: () => ui.terminal.screen.getLines().map((line) => line.trimEnd()),
		query<T>(selector: string): T {
			return root.querySelector(selector) as T;
		},
		async [Symbol.asyncDispose]() {
			unmount();
			// React flushes passive effects on a scheduler task that reads `window.event`.
			await new Promise((resolve) => setImmediate(resolve));
			shims[Symbol.dispose]();
			await ui[Symbol.asyncDispose]();
		},
	} satisfies TestUI & Record<string, unknown>;
}

describe('react example', () => {
	it('mounts, styles, and paints the initial tree', async () => {
		await using ui = await setup();

		await expect.poll(ui.lines, { timeout: 2000 }).toEqual([
			'tasks · 1 left',
			'new  … [add]',
			// Form controls are not painted; option labels fall through as plain text.
			'allactivedone',
			'showing all',
			' [x] render with react',
			' [ ] type into an input',
			// React fills a textarea's default value with a text child; unpainted controls show it.
			'hello',
			'notes · 5 chars',
			'move the mouse',
			'',
		]);
	});

	it('types a task through the terminal and adds it with Enter', async () => {
		await using ui = await setup();
		// React assigns `input.name` as a property, which @clack/ui does not reflect yet.
		// React commits on a scheduler task, so the tree is not there until the first paint.
		await expect.poll(ui.lines).toContain('new  … [add]');
		const draft = ui.query<HTMLInputElement>('input');

		ui.terminal.press('Tab');
		await expect.poll(() => ui.document.activeElement).toBe(draft);

		ui.terminal.type('ship it');
		await expect.poll(ui.lines).toContain('new  ship it [add]');

		ui.terminal.press('Enter');
		await expect.poll(ui.lines).toContain(' [ ] ship it');
		expect(ui.lines()).toContain('tasks · 2 left');
		expect(ui.lines()).toContain('new  … [add]');
		expect(draft.value).toBe('');
	});

	it('toggles a row and adds a task with the mouse', async () => {
		await using ui = await setup();
		// SGR mouse reports are 1-based: press then release at the same cell.
		const click = (x: number, y: number): void =>
			ui.terminal.type(`\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`);

		// Hit testing uses the last painted frame, so wait for the first one.
		await expect.poll(ui.lines).toContain(' [ ] type into an input');
		click(2, 5);
		await expect.poll(ui.lines).toContain(' [x] type into an input');
		expect(ui.lines()).toContain('tasks · 0 left');
		expect(ui.lines()).toContain('button 0 down 2,5');

		ui.terminal.press('Tab');
		ui.terminal.type('by mouse');
		await expect.poll(ui.lines).toContain('new  by mouse [add]');
		click(15, 1);
		await expect.poll(ui.lines).toContain(' [ ] by mouse');
	});

	it('filters through the select', async () => {
		await using ui = await setup();
		await expect.poll(ui.lines).toContain('showing all');
		const select = ui.query<HTMLSelectElement>('select');
		select.value = 'done';
		select.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.poll(ui.lines).toContain('showing done');
		expect(select.value).toBe('done');
		expect(ui.lines()).not.toContain(' [ ] type into an input');
	});
});
