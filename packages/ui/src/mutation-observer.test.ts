import { describe, expect, it } from 'vitest';
import { createHTMLDocument } from './dom.ts';
import { MutationObserver, type MutationRecord } from './mutation-observer.ts';

describe('MutationObserver', () => {
	it('observes child list changes', async () => {
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		const records = await new Promise<MutationRecord[]>((resolve) => {
			new MutationObserver(resolve).observe(div, { childList: true });
			div.append('x');
		});
		expect(records[0]!.addedNodes).toHaveLength(1);
	});
});
