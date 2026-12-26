import type { StyleSheet } from '@bomb.sh/css';
import type { Document } from '../dom.ts';
import { styleDocumentOf } from './style-document.ts';

/** The css sheets each document adopted, in its `adoptedStyleSheets` order. */
const adopted = new WeakMap<Document, { sheet: CSSStyleSheet; handle: StyleSheet }[]>();

/**
 * A constructed stylesheet (https://drafts.csswg.org/cssom/#the-cssstylesheet-interface), shared by the
 * documents that adopt it. Rules aren't exposed yet: a sheet is read and written as text.
 */
export class CSSStyleSheet {
	#text = '';
	/** The documents whose `adoptedStyleSheets` hold this sheet. */
	readonly #documents = new Set<Document>();

	/** Replaces the sheet's rules with `text`, and restyles every document that adopted it. */
	replaceSync(text: string): void {
		this.#text = `${text}`;
		for (const document of this.#documents) {
			const style = styleDocumentOf(document);
			for (const entry of adopted.get(document) ?? []) {
				if (entry.sheet === this) {
					style.replaceStyleSheet(entry.handle, this.#text);
				}
			}
			document.notify([]);
		}
	}

	/** As `replaceSync`. The engine loads no `@import`, so nothing is awaited. */
	async replace(text: string): Promise<CSSStyleSheet> {
		this.replaceSync(text);
		return this;
	}

	/** @internal The sheet's text. */
	static textOf(sheet: CSSStyleSheet): string {
		return sheet.#text;
	}

	/** @internal Whether `document` holds the sheet. */
	static setAdopted(
		sheet: CSSStyleSheet,
		{ document, held }: { document: Document; held: boolean },
	): void {
		if (held) {
			sheet.#documents.add(document);
		} else {
			sheet.#documents.delete(document);
		}
	}
}

/** Gives `document`'s cascade `sheets`, in order, after its built-in sheet and replacing what it adopted before. */
export function adoptStyleSheets(document: Document, sheets: readonly CSSStyleSheet[]): void {
	const style = styleDocumentOf(document);
	const previous = adopted.get(document) ?? [];
	for (const { sheet, handle } of previous) {
		style.removeStyleSheet(handle);
		CSSStyleSheet.setAdopted(sheet, { document, held: false });
	}
	// An array changed in place can pass through holes, as `pop()` deletes before it shortens.
	const next = sheets
		.filter((sheet) => sheet !== undefined)
		.map((sheet) => {
			CSSStyleSheet.setAdopted(sheet, { document, held: true });
			return {
				sheet,
				handle: style.addStyleSheet(CSSStyleSheet.textOf(sheet), { origin: 'author' }),
			};
		});
	adopted.set(document, next);
	document.notify([]);
}
