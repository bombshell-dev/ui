import { describe, expect, it, vi } from 'vitest';
import { createTestUI } from '../test/ui.ts';
import { Document } from './dom.ts';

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
		document.appendChild(element);
		notify.mockClear();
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
		owner.appendChild(element);
		element.setAttributeNode(attr);
		notifyOwner.mockClear();

		attr.value = 'updated';

		expect(element.getAttribute('data-state')).toBe('updated');
		expect(notifyOwner).toHaveBeenCalledOnce();
		expect(notifySource).not.toHaveBeenCalled();
	});
});
