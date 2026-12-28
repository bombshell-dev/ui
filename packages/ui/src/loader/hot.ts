import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { CSSStyleSheet } from '../css/style-sheet.ts';

/**
 * Keeps `sheet` in step with the file at `url`: each change replaces the sheet's text, which restyles every
 * document that adopted it, so the app keeps its state.
 *
 * It watches the file's directory, not the file, because editors that save by writing a new file and renaming
 * it over the old one end a watch on the file itself. The watch doesn't keep the process alive.
 */
export function hotStyleSheet(sheet: CSSStyleSheet, url: string): void {
	const path = fileURLToPath(url);
	const name = path.slice(path.lastIndexOf('/') + 1);
	let text: string | undefined;
	let reading: Promise<void> | undefined;
	const reload = async (): Promise<void> => {
		let next: string;
		try {
			next = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
		} catch {
			// Mid-save, the file can be missing for a moment: the rename that follows reloads it.
			return;
		}
		if (next !== text) {
			text = next;
			sheet.replaceSync(next);
		}
	};
	const watcher = watch(new URL('./', url), (_event, filename) => {
		if (filename === name) {
			reading = (reading ?? Promise.resolve()).then(reload);
		}
	});
	watcher.unref();
}
