import { describe, expect, it, vi } from 'vitest';
import { createHTMLDocument } from '../dom.ts';
import { MutationObserver, type MutationRecord } from './mutation-observer.ts';

function setup() {
	const document = createHTMLDocument(() => {});
	const parent = document.createElement('div');
	const child = document.createElement('span');
	parent.append(child);
	return { document, parent, child };
}

function summary(records: MutationRecord[]) {
	return records.map((record) => ({
		type: record.type,
		target: record.target,
		added: Array.from(record.addedNodes),
		removed: Array.from(record.removedNodes),
		previousSibling: record.previousSibling,
		nextSibling: record.nextSibling,
	}));
}

describe('MutationObserver', () => {
	it('delivers records in a microtask', async () => {
		const { parent } = setup();
		const records = await new Promise<MutationRecord[]>((resolve) => {
			new MutationObserver(resolve).observe(parent, { childList: true });
			parent.append('x');
		});
		expect(records).toHaveLength(1);
		expect(records[0]!.addedNodes).toHaveLength(1);
	});

	it('reports the siblings around an inserted node', () => {
		const { document, parent, child } = setup();
		const last = document.createElement('b');
		parent.append(last);
		const observer = new MutationObserver(() => {});
		observer.observe(parent, { childList: true });
		const middle = document.createElement('i');
		parent.insertBefore(middle, last);
		const appended = document.createElement('u');
		parent.appendChild(appended);
		expect(summary(observer.takeRecords())).toEqual([
			{
				type: 'childList',
				target: parent,
				added: [middle],
				removed: [],
				previousSibling: child,
				nextSibling: last,
			},
			{
				type: 'childList',
				target: parent,
				added: [appended],
				removed: [],
				previousSibling: last,
				nextSibling: null,
			},
		]);
	});

	it('sees descendants only with subtree', () => {
		const { parent, child } = setup();
		const shallow = new MutationObserver(() => {});
		const deep = new MutationObserver(() => {});
		shallow.observe(parent, { childList: true, attributes: true });
		deep.observe(parent, { childList: true, attributes: true, subtree: true });
		child.setAttribute('title', 'x');
		child.append('text');
		expect(shallow.takeRecords()).toEqual([]);
		expect(deep.takeRecords().map((record) => record.type)).toEqual(['attributes', 'childList']);
	});

	it('filters attributes and keeps old values on request', () => {
		const { parent } = setup();
		parent.setAttribute('id', 'a');
		const observer = new MutationObserver(() => {});
		observer.observe(parent, { attributeFilter: ['id'], attributeOldValue: true });
		parent.setAttribute('title', 'ignored');
		parent.setAttribute('id', 'b');
		const records = observer.takeRecords();
		expect(records.map((record) => [record.attributeName, record.oldValue])).toEqual([['id', 'a']]);
	});

	it('queues one record with the old value if either matching registration requests it', () => {
		const { parent, child } = setup();
		child.setAttribute('id', 'a');
		const observer = new MutationObserver(() => {});
		observer.observe(child, { attributes: true });
		observer.observe(parent, { subtree: true, attributeOldValue: true });
		child.setAttribute('id', 'b');

		observer.observe(child, { attributeOldValue: true });
		observer.observe(parent, { subtree: true, attributes: true });
		child.setAttribute('id', 'c');
		expect(observer.takeRecords().map((record) => record.oldValue)).toEqual(['a', 'b']);
	});

	it('delivers independent batches in first mutation order for observers sharing a callback', async () => {
		const { parent } = setup();
		const callback = vi.fn();
		const first = new MutationObserver(callback);
		const second = new MutationObserver(callback);
		first.observe(parent, { childList: true });
		second.observe(parent, { childList: true, attributes: true });
		parent.setAttribute('id', 'a');
		parent.append('text');
		await Promise.resolve();

		expect(callback).toHaveBeenCalledTimes(2);
		expect(callback.mock.contexts[0]).toBe(second);
		expect(callback.mock.calls[0]![1]).toBe(second);
		expect(callback.mock.calls[0]![0]).toMatchObject([
			{ type: 'attributes' },
			{ type: 'childList' },
		]);
		expect(callback.mock.contexts[1]).toBe(first);
		expect(callback.mock.calls[1]![1]).toBe(first);
		expect(callback.mock.calls[1]![0]).toMatchObject([{ type: 'childList' }]);
	});

	it('replaces options on repeated observation without losing queued records', () => {
		const { parent } = setup();
		const observer = new MutationObserver(() => {});
		observer.observe(parent, { childList: true });
		parent.append('before');
		observer.observe(parent, { attributes: true });
		parent.append('ignored');
		parent.setAttribute('id', 'after');
		expect(observer.takeRecords().map((record) => record.type)).toEqual([
			'childList',
			'attributes',
		]);
	});

	it('skips delivery when takeRecords drains the queue', async () => {
		const { parent } = setup();
		const callback = vi.fn();
		const observer = new MutationObserver(callback);
		observer.observe(parent, { childList: true });
		parent.append('queued');
		const records = observer.takeRecords();
		await Promise.resolve();
		expect(callback).not.toHaveBeenCalled();

		parent.append('later');
		await Promise.resolve();
		expect(callback).toHaveBeenCalledTimes(1);
		expect(records).toHaveLength(1);
	});

	it('discards pending delivery and stops observing all targets after disconnect', async () => {
		const { parent, child } = setup();
		const callback = vi.fn();
		const observer = new MutationObserver(callback);
		observer.observe(parent, { childList: true });
		observer.observe(child, { attributes: true });
		parent.append('queued');
		observer.disconnect();
		parent.append('after');
		child.setAttribute('id', 'after');
		await Promise.resolve();
		expect(callback).not.toHaveBeenCalled();
		expect(observer.takeRecords()).toEqual([]);
	});

	it('delivers mutations made in the callback in a later microtask', async () => {
		const { parent } = setup();
		const batches: (string | null)[][] = [];
		const observer = new MutationObserver((records) => {
			batches.push(records.map((record) => record.attributeName));
			if (batches.length === 1) parent.setAttribute('title', 'later');
		});
		observer.observe(parent, { attributes: true });
		parent.setAttribute('id', 'initial');
		await Promise.resolve();
		expect(batches).toEqual([['id']]);
		await Promise.resolve();
		expect(batches).toEqual([['id'], ['title']]);
	});

	it('queues one record when replacing a child', () => {
		const { document, parent, child } = setup();
		const replacement = document.createElement('p');
		const observer = new MutationObserver(() => {});
		observer.observe(parent, { childList: true });
		parent.replaceChild(replacement, child);
		expect(summary(observer.takeRecords())).toEqual([
			{
				type: 'childList',
				target: parent,
				added: [replacement],
				removed: [child],
				previousSibling: null,
				nextSibling: null,
			},
		]);
	});

	it('keeps the child when replacing it with an ancestor fails', () => {
		const { document, parent, child } = setup();
		const root = document.createElement('section');
		root.append(parent);
		expect(() => parent.replaceChild(root, child)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		expect(() => child.replaceWith(root)).toThrow(
			expect.objectContaining({ name: 'HierarchyRequestError' }),
		);
		expect(child.parentNode).toBe(parent);
		expect(parent.parentNode).toBe(root);
	});

	it('records a fragment giving up its children', () => {
		const { document, parent } = setup();
		const fragment = document.createDocumentFragment();
		const a = document.createElement('a');
		const b = document.createElement('b');
		fragment.append(a, b);
		const observer = new MutationObserver(() => {});
		observer.observe(fragment, { childList: true });
		observer.observe(parent, { childList: true });
		parent.appendChild(fragment);
		expect(
			summary(observer.takeRecords()).map(({ target, added, removed }) => ({
				target,
				added,
				removed,
			})),
		).toEqual([
			{ target: fragment, added: [], removed: [a, b] },
			{ target: parent, added: [a, b], removed: [] },
		]);
	});
});
