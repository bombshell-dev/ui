import { describe, expect, it } from 'vitest';
import { createTestUI } from '../../test/ui.ts';
import { CSSStyleSheet } from '../css/style-sheet.ts';

describe('CSS transforms', () => {
	it('spins a generated glyph through its turned forms as an animation rotates it', async () => {
		await using ui = await createTestUI({ cols: 10, rows: 1 });
		const { document, terminal } = ui;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@keyframes spin { to { transform: rotate(360deg) } }
			p::before { content: '◐'; display: inline-block; animation: spin 400ms linear infinite }
		`);
		document.adoptedStyleSheets = [sheet];
		document.body!.innerHTML = '<p> loading</p>';

		const seen = new Set<string>();
		await expect
			.poll(
				() => {
					const line = terminal.screen.getLines()[0]!.trimEnd();
					if (line !== '') {
						seen.add(line);
					}
					return seen.size;
				},
				{ interval: 10, timeout: 3000 },
			)
			.toBe(4);
		expect([...seen].toSorted()).toEqual(['◐ loading', '◑ loading', '◒ loading', '◓ loading']);
	});
});
