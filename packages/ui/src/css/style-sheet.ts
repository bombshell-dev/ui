/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */
/* oxlint-disable bombshell-dev/max-params -- addRule is WebIDL's, with a selector, a style and an index. */
import type { Document, Element } from '../dom.ts';
import { cascadeTextOf, CSSRuleList, RuleContainer, setMediaListFactory } from './css-rules.ts';
import { liveList } from './live-list.ts';
import { parseRuleList } from './rule-syntax.ts';
import { authorSheetsChanged, setAuthorSheetSource } from './style-document.ts';

/** Each document's adopted sheets, in its `adoptedStyleSheets` order. */
const adopted = new WeakMap<Document, readonly CSSStyleSheet[]>();
/** Each document's own sheets: those of its connected `style` elements, in no particular order. */
const ownSheets = new WeakMap<Document, Set<CSSStyleSheet>>();

/** Where a sheet's media list reads and writes its text: a constructed sheet's own, or its owner's `media`. */
interface MediaSource {
	get(): string;
	set(text: string): void;
}

/** The queries of a media list, split at its top-level commas. */
function mediaQueries(text: string): string[] {
	const queries: string[] = [];
	let depth = 0;
	let start = 0;
	for (let index = 0; index <= text.length; index++) {
		const char = text[index];
		if (char === '(') {
			depth++;
		} else if (char === ')') {
			depth = Math.max(0, depth - 1);
		} else if (index === text.length || (char === ',' && depth === 0)) {
			const query = text.slice(start, index).trim();
			if (query !== '') {
				queries.push(query);
			}
			start = index + 1;
		}
	}
	return queries;
}

/**
 * The media a sheet applies to (https://drafts.csswg.org/cssom/#the-medialist-interface). Queries are kept as
 * written rather than serialized again, as css evaluates them.
 */
export class MediaList {
	readonly #source: MediaSource;

	/** @internal */
	constructor(source: MediaSource) {
		this.#source = source;
	}

	get mediaText(): string {
		return mediaQueries(this.#source.get()).join(', ');
	}

	set mediaText(text: string) {
		this.#source.set(`${text ?? ''}`);
	}

	get length(): number {
		return mediaQueries(this.#source.get()).length;
	}

	item(index: number): string | null {
		return mediaQueries(this.#source.get())[index] ?? null;
	}

	toString(): string {
		return this.mediaText;
	}
}

setMediaListFactory((source) => new MediaList(source));

export interface CSSStyleSheetInit {
	media?: string | MediaList;
	disabled?: boolean;
}

/** What a `style` element gives the sheet it owns. */
interface Owner {
	node: Element;
	text: string;
	media: MediaSource;
	title(): string | null;
}

/**
 * A CSS style sheet (https://drafts.csswg.org/cssom/#the-cssstylesheet-interface). A constructed one is shared by
 * the documents that adopt it; a `style` element's belongs to it. Rules aren't exposed yet: a sheet is read and
 * written as text.
 */
export class CSSStyleSheet {
	#text = '';
	#disabled = false;
	readonly #owner: Owner | undefined;
	readonly #media: MediaList;
	/**
	 * The documents whose `adoptedStyleSheets` hold this sheet, held weakly so that a sheet shared between
	 * UIs doesn't keep a closed one's document alive.
	 */
	readonly #documents = new Set<WeakRef<Document>>();
	/** Each held document's entry in `#documents`, to drop it again. */
	readonly #refs = new WeakMap<Document, WeakRef<Document>>();

	/** Set while `ownedBy` makes a `style` element's sheet, which the constructor then doesn't treat as constructed. */
	static #pendingOwner: Owner | undefined;

	constructor(options: CSSStyleSheetInit = {}) {
		this.#owner = CSSStyleSheet.#pendingOwner;
		CSSStyleSheet.#pendingOwner = undefined;
		if (this.#owner) {
			this.#text = this.#owner.text;
			this.#media = new MediaList(this.#owner.media);
			return;
		}
		let media = '';
		this.#media = new MediaList({
			get: () => media,
			set: (text) => {
				media = text;
				this.#changed();
			},
		});
		options ??= {};
		media = typeof options.media === 'string' ? options.media : (options.media?.mediaText ?? '');
		this.#disabled = Boolean(options.disabled);
	}

	/** @internal A `style` element's new sheet (https://drafts.csswg.org/cssom/#create-a-css-style-sheet). */
	static ownedBy(owner: Owner): CSSStyleSheet {
		CSSStyleSheet.#pendingOwner = owner;
		return new CSSStyleSheet();
	}

	/** The media the sheet applies to. Setting it sets the list's text. */
	get media(): MediaList {
		return this.#media;
	}

	set media(text: string | MediaList) {
		this.#media.mediaText = `${text}`;
	}

	get type(): string {
		return 'text/css';
	}

	get href(): string | null {
		return null;
	}

	get ownerNode(): Element | null {
		return this.#owner?.node ?? null;
	}

	get parentStyleSheet(): CSSStyleSheet | null {
		return null;
	}

	get ownerRule(): null {
		return null;
	}

	/** The sheet's style sheet set, or null for none. An empty title is none. */
	get title(): string | null {
		return this.#owner?.title() || null;
	}

	/** A disabled sheet stays in its document's lists but leaves the cascade. */
	get disabled(): boolean {
		return this.#disabled;
	}

	set disabled(value: boolean) {
		const disabled = Boolean(value);
		if (disabled !== this.#disabled) {
			this.#disabled = disabled;
			this.#changed();
		}
	}

	/** Replaces the sheet's rules with `text`, and restyles every document that adopted it. */
	replaceSync(text: string): void {
		this.#assertConstructed();
		this.#text = `${text}`;
		// The old rules leave the sheet; new ones are read from the text when asked for.
		this.#rules?.detach();
		this.#rules = undefined;
		this.#changed();
	}

	/** The sheet's rules, read from its text the first time they're asked for. */
	#rules: RuleContainer | undefined;

	#ruleContainer(): RuleContainer {
		if (this.#rules === undefined) {
			this.#rules = new RuleContainer(
				{
					sheet: this,
					rule: null,
					changed: () => {
						// Once CSSOM changes a rule, the rules are the sheet's text.
						this.#text = this.#rules!.rules.map(cascadeTextOf).join('\n');
						this.#changed();
					},
				},
				{ context: 'top', constructed: this.#owner === undefined },
			);
			this.#rules.load(parseRuleList(this.#text));
		}
		return this.#rules;
	}

	/** One list for the sheet's life, though `replaceSync` swaps the rules it holds. */
	readonly #cssRules = new CSSRuleList(() => this.#ruleContainer().rules);

	/** https://drafts.csswg.org/cssom/#dom-cssstylesheet-cssrules */
	get cssRules(): CSSRuleList {
		return this.#cssRules;
	}

	/** @deprecated As `cssRules`. */
	get rules(): CSSRuleList {
		return this.cssRules;
	}

	insertRule(rule: string, index = 0): number {
		if (arguments.length === 0) {
			throw new TypeError('insertRule requires a rule');
		}
		return this.#ruleContainer().insert(`${rule}`, index);
	}

	deleteRule(index: number): void {
		if (arguments.length === 0) {
			throw new TypeError('deleteRule requires an index');
		}
		this.#ruleContainer().delete(index);
	}

	/** @deprecated Use `insertRule`. https://drafts.csswg.org/cssom/#dom-cssstylesheet-addrule */
	addRule(selector = 'undefined', style = 'undefined', index?: number): number {
		const text = `${selector} { ${style} }`;
		this.insertRule(text, index ?? this.cssRules.length);
		return -1;
	}

	/** @deprecated Use `deleteRule`. */
	removeRule(index = 0): void {
		this.deleteRule(index);
	}

	/** As `replaceSync`. The engine loads no `@import`, so nothing is awaited. */
	async replace(text: string): Promise<CSSStyleSheet> {
		this.replaceSync(text);
		return this;
	}

	/** Only a constructed sheet can be replaced: an owned one follows its owner. */
	#assertConstructed(): void {
		if (this.#owner) {
			throw new DOMException(
				"Can't replace a style sheet that wasn't constructed",
				'NotAllowedError',
			);
		}
	}

	/** Restyles the documents whose cascade holds this sheet. */
	#changed(): void {
		if (this.#owner) {
			if (this.#owner.node.isConnected) {
				authorSheetsChanged(this.#owner.node.ownerDocument);
			}
			return;
		}
		for (const ref of this.#documents) {
			const document = ref.deref();
			if (document === undefined) {
				this.#documents.delete(ref);
			} else {
				authorSheetsChanged(document);
			}
		}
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

/** Gives `document`'s cascade `sheets`, in order, after its own sheets and replacing what it adopted before. */
export function adoptStyleSheets(document: Document, sheets: readonly CSSStyleSheet[]): void {
	for (const sheet of adopted.get(document) ?? []) {
		CSSStyleSheet.setAdopted(sheet, { document, held: false });
	}
	// An array changed in place can pass through holes, as `pop()` deletes before it shortens.
	const next = sheets.filter((sheet) => sheet !== undefined);
	for (const sheet of next) {
		CSSStyleSheet.setAdopted(sheet, { document, held: true });
	}
	adopted.set(document, next);
	authorSheetsChanged(document);
}

/**
 * Each document's preferred CSS style sheet set name: the title of the first titled sheet it added, or none. Sheets
 * with another title start disabled. (https://drafts.csswg.org/cssom/#preferred-css-style-sheet-set-name)
 */
const preferredSetNames = new WeakMap<Document, string>();

/**
 * Adds a connected `style` element's sheet to its document's own sheets.
 * https://drafts.csswg.org/cssom/#add-a-css-style-sheet
 */
export function addOwnSheet(document: Document, sheet: CSSStyleSheet): void {
	let sheets = ownSheets.get(document);
	if (!sheets) {
		sheets = new Set();
		ownSheets.set(document, sheets);
	}
	sheets.add(sheet);
	authorSheetsChanged(document);
	if (sheet.disabled) {
		return;
	}
	// A style element's sheet is never an alternate one, and nothing here sets a last set name, so those steps fall away.
	const title = sheet.title ?? '';
	if (title !== '' && (preferredSetNames.get(document) ?? '') === '') {
		preferredSetNames.set(document, title);
	}
	if (title !== '' && title !== preferredSetNames.get(document)) {
		sheet.disabled = true;
	}
}

/** Removes a `style` element's sheet from its document's own sheets. */
export function removeOwnSheet(document: Document, sheet: CSSStyleSheet): void {
	if (ownSheets.get(document)?.delete(sheet)) {
		authorSheetsChanged(document);
	}
}

/** `Node.DOCUMENT_POSITION_FOLLOWING`, which this module can't import without a cycle. */
const DOCUMENT_POSITION_FOLLOWING = 4;

/** https://drafts.csswg.org/cssom/#documentorshadowroot-document-or-shadow-root-css-style-sheets */
export function ownStyleSheets(document: Document): CSSStyleSheet[] {
	return [...(ownSheets.get(document) ?? [])].toSorted((a, b) =>
		a.ownerNode!.compareDocumentPosition(b.ownerNode!) & DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
	);
}

/** https://drafts.csswg.org/cssom/#the-stylesheetlist-interface: a document's own sheets, live, in tree order. */
export class StyleSheetList implements Iterable<CSSStyleSheet> {
	readonly [index: number]: CSSStyleSheet;

	/** @internal */
	constructor(document: Document) {
		const sheets = (): CSSStyleSheet[] => ownStyleSheets(document);
		const list = liveList(this, sheets);
		listSources.set(list, sheets);
		return list;
	}

	get length(): number {
		return listSources.get(this)!().length;
	}

	item(index: number): CSSStyleSheet | null {
		return listSources.get(this)!()[index >>> 0] ?? null;
	}

	*[Symbol.iterator](): IterableIterator<CSSStyleSheet> {
		yield* listSources.get(this)!();
	}
}

/** Each list's sheets, kept outside it since a list is a proxy that private fields can't see through. */
const listSources = new WeakMap<StyleSheetList, () => CSSStyleSheet[]>();

/**
 * A media list css can't read as one, since it holds a block or a declaration, matches nothing, as an invalid
 * query doesn't.
 */
const UNSAFE_MEDIA = /[{};]/;

/**
 * The text css compiles for `sheet`: its rules, inside an `@media` rule for its media list. The `@media` wrap
 * gives the same result as a media list for every rule the engine reads, `@import` aside, which it doesn't load.
 */
function cascadeText(sheet: CSSStyleSheet): string {
	const text = CSSStyleSheet.textOf(sheet);
	const media = sheet.media.mediaText;
	if (media === '') {
		return text;
	}
	if (UNSAFE_MEDIA.test(media)) {
		return '';
	}
	return `@media ${media} {\n${text}\n}`;
}

/**
 * The final CSS style sheets (https://drafts.csswg.org/cssom/#css-style-sheet-collections) that are enabled: a
 * document's own, in tree order, then the ones it adopted. An owned sheet's key is its owner, so a `style`
 * element whose text changes, which gets a new sheet, keeps its place in the cascade.
 */
setAuthorSheetSource((document) =>
	[...ownStyleSheets(document), ...(adopted.get(document) ?? [])]
		.filter((sheet) => !sheet.disabled)
		.map((sheet) => ({ key: sheet.ownerNode ?? sheet, text: cascadeText(sheet) })),
);
