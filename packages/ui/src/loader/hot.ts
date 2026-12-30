import { watch, type FSWatcher } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { CSSStyleSheet } from '../css/style-sheet.ts';

/**
 * Keeps `sheet` in step with the file at `url`: each change replaces the sheet's text, which restyles every
 * document that adopted it, so the app keeps its state.
 *
 * It watches the file's directory, not the file, because editors that save by writing a new file and renaming
 * it over the old one end a watch on the file itself. The watch doesn't keep the process alive, and a watch that
 * can't start or later fails (such as Linux running out of watchers) warns and leaves the app running without
 * hot reload for that sheet.
 */
export function hotStyleSheet(sheet: CSSStyleSheet, url: string): void {
	const file = new URL(url);
	// The watcher names files as the platform spells them, so the name is the URL's last segment, decoded.
	const name = decodeURIComponent(file.pathname.slice(file.pathname.lastIndexOf('/') + 1));
	let text = CSSStyleSheet.textOf(sheet);
	let reading = Promise.resolve();
	const reload = async (): Promise<void> => {
		let next: string;
		try {
			next = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
		} catch {
			// Mid-save, the file can be missing for a moment: the rename that follows reloads it.
			return;
		}
		if (next !== text) {
			text = next;
			sheet.replaceSync(next);
		}
	};
	const warn = (what: string, error: unknown): void => {
		process.emitWarning(`Couldn't ${what} ${url}: ${String(error)}`, 'HotReloadWarning');
	};
	let watcher: FSWatcher;
	try {
		watcher = watch(new URL('./', url), (_event, filename) => {
			if (filename === name) {
				// A failed reload is reported and the next change still reloads.
				reading = reading.then(reload).catch((error: unknown) => warn('reload', error));
			}
		});
	} catch (error) {
		warn('watch', error);
		return;
	}
	watcher.on('error', (error) => {
		warn('watch', error);
		watcher.close();
	});
	watcher.unref();
}
