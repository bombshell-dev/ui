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
	/**
	 * The documents whose `adoptedStyleSheets` hold this sheet, held weakly so that a sheet shared between
	 * UIs doesn't keep a closed one's document alive.
	 */
	readonly #documents = new Set<WeakRef<Document>>();
	/** Each held document's entry in `#documents`, to drop it again. */
	readonly #refs = new WeakMap<Document, WeakRef<Document>>();

	/** Replaces the sheet's rules with `text`, and restyles every document that adopted it. */
	replaceSync(text: string): void {
		this.#text = `${text}`;
		for (const ref of this.#documents) {
			const document = ref.deref();
			if (document === undefined) {
				this.#documents.delete(ref);
				continue;
			}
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
		const ref = sheet.#refs.get(document);
		if (held && ref === undefined) {
			const next = new WeakRef(document);
			sheet.#refs.set(document, next);
			sheet.#documents.add(next);
		} else if (!held && ref !== undefined) {
			sheet.#refs.delete(document);
			sheet.#documents.delete(ref);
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
