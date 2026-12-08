import { PassThrough, Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../test/ui.ts';
import { createUI } from './ui.ts';
import { Document, type HTMLTitleElement } from './dom.ts';

describe('UI', () => {
	it('preserves unchanged siblings across updates and attachment of a dirty subtree', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 4 });
		const { document, terminal } = ui;
		const left = document.createElement('div');
		const right = document.createElement('div');
		const value = document.createTextNode('before');
		left.appendChild(value);
		right.appendChild(document.createTextNode('stable'));
		document.body!.appendChild(left);
		document.body!.appendChild(right);
		await expect.poll(() => terminal.screen).toHaveText('beforestable');

		for (const data of ['after', 'again']) {
			value.data = data;
			await expect.poll(() => terminal.screen).toHaveText(`${data}stable`);
		}
		const added = document.createElement('div');
		added.appendChild(document.createTextNode('new'));
		document.body!.appendChild(added);
		await expect.poll(() => terminal.screen).toHaveText('againstablenew');
	});

	it('reflects document.title in the terminal title without painting it', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const { document, terminal } = ui;
		document.body!.appendChild(document.createTextNode('body'));
		document.title = ' hello \n world ';

		await expect.poll(() => terminal.title).toBe('hello world');
		expect(terminal.screen.getLines()).toEqual(['body', '']);

		const title = document.querySelector('title') as HTMLTitleElement;
		title.text = 'changed';
		await expect.poll(() => terminal.title).toBe('changed');
	});

	it('strips control characters before writing the terminal title', async () => {
		await using ui = await createTestUI({ cols: 20, rows: 2 });
		const { document, terminal } = ui;
		document.title = 'safe\u001b]2;pwned\u0007\u009b';

		await expect.poll(() => terminal.title).toBe('safe]2;pwned');
	});

	// Termless backends ignore the XTWINOPS title stack, so assert the protocol itself.
	it("saves the terminal's own title and restores it when the document title clears and on exit", async () => {
		let written = '';
		const output = new Writable({
			write(chunk: Buffer, _encoding, callback) {
				written += chunk.toString();
				callback();
			},
		});
		const controller = new AbortController();
		const ui = await createUI({
			input: new PassThrough(),
			output,
			signal: controller.signal,
		});
		const running = ui.main();
		const titleSequences = (): string[] =>
			// oxlint-disable-next-line eslint/no-control-regex -- Title sequences start with ESC.
			written.match(/\u001b\[2[23];2t|\u001b\]2;[^\u001b]*\u001b\\/g) ?? [];

		ui.document.title = 'app';
		await expect.poll(titleSequences).toHaveLength(2);
		ui.document.title = '';
		await expect.poll(titleSequences).toHaveLength(3);
		ui.document.title = 'again';
		await expect.poll(titleSequences).toHaveLength(5);
		controller.abort();
		await running;

		const PUSH = '\u001b[22;2t';
		const POP = '\u001b[23;2t';
		const osc = (title: string): string => `\u001b]2;${title}\u001b\\`;
		expect(titleSequences()).toEqual([PUSH, osc('app'), POP, PUSH, osc('again'), POP]);
	});

	it('renders hello world in the terminal', async () => {
		await using ui = await createTestUI({ cols: 80, rows: 24 });
		const { terminal, document } = ui;

		document.documentElement!.appendChild(document.createTextNode('hello world'));

		await expect.poll(() => terminal.screen, { timeout: 2000 }).toHaveText('hello world');
	});

	it('repaints when an existing text node changes', async () => {
		await using ui = await createTestUI({ cols: 12, rows: 2 });
		const { terminal, document } = ui;
		const text = document.createTextNode('before');
		document.documentElement!.appendChild(text);

		await expect.poll(() => terminal.screen.getLines()).toEqual(['before', '']);
		text.data = 'after';
		await expect.poll(() => terminal.screen.getLines()).toEqual(['after', '']);
	});

	it('notifies after inserting and removing the document root', () => {
		const notify = vi.fn();
		const document = new Document(notify);
		const root = document.createElement('div');
		notify.mockImplementation(() => document.documentElement);

		document.appendChild(root);
		expect(notify).toHaveBeenCalledOnce();
		expect(notify).toHaveLastReturnedWith(root);

		document.removeChild(root);
		expect(notify).toHaveBeenCalledTimes(2);
		expect(notify).toHaveLastReturnedWith(null);
	});

	it('notifies with attached attribute values and ignores detached attributes', () => {
		const notify = vi.fn();
		const document = new Document(notify);
		const element = document.createElement('div');
		notify.mockImplementation(() => element.getAttribute('data-state'));

		element.setAttribute('data-state', 'first');
		const attr = element.getAttributeNode('data-state')!;
		expect(notify).toHaveBeenCalledOnce();
		expect(notify).toHaveLastReturnedWith('first');

		attr.value = 'updated';
		expect(notify).toHaveBeenCalledTimes(2);
		expect(notify).toHaveLastReturnedWith('updated');

		const replacement = document.createAttribute('data-state');
		replacement.value = 'replacement';
		expect(notify).toHaveBeenCalledTimes(2);
		element.setAttributeNode(replacement);
		expect(notify).toHaveBeenCalledTimes(3);
		expect(notify).toHaveLastReturnedWith('replacement');

		attr.value = 'detached';
		expect(notify).toHaveBeenCalledTimes(3);
		element.removeAttributeNode(replacement);
		expect(notify).toHaveBeenCalledTimes(4);
		expect(notify).toHaveLastReturnedWith(null);

		replacement.value = 'removed';
		expect(notify).toHaveBeenCalledTimes(4);
	});

	it('notifies the owning element document when an attribute changes', () => {
		const notifySource = vi.fn();
		const source = new Document(notifySource);
		const notifyOwner = vi.fn();
		const owner = new Document(notifyOwner);
		const attr = source.createAttribute('data-state');
		const element = owner.createElement('div');
		element.setAttributeNode(attr);
		notifyOwner.mockClear();

		attr.value = 'updated';

		expect(element.getAttribute('data-state')).toBe('updated');
		expect(notifyOwner).toHaveBeenCalledOnce();
		expect(notifySource).not.toHaveBeenCalled();
	});
});
