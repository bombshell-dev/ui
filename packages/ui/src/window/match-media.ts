/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */

import { StyleDocument } from '@bomb.sh/css';
import { Node, type EventOptions } from '../dom.ts';
import type { ListenerCallback } from '../events/event-target.ts';
import { defineEventHandlers } from '../events/event-handlers.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { observeColorScheme, preferredColorScheme, type ColorScheme } from '../css/environment.ts';

export interface MediaQueryListEventInit extends EventOptions {
	media?: string;
	matches?: boolean;
}

/** https://drafts.csswg.org/cssom-view/#mediaquerylistevent */
export class MediaQueryListEvent extends Event {
	readonly media: string;
	readonly matches: boolean;

	constructor(type: string, options: MediaQueryListEventInit = {}) {
		if (arguments.length === 0) {
			throw new TypeError('MediaQueryListEvent requires a type');
		}
		options ??= {};
		super(type, options);
		this.media = String(options.media ?? '');
		this.matches = Boolean(options.matches);
	}
}

type LegacyListener = ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null;

/**
 * A media query and whether it matches, kept current: a `change` event fires each time a change to
 * the environment, such as the terminal switching between dark and light, flips `matches`.
 * https://drafts.csswg.org/cssom-view/#the-mediaquerylist-interface
 */
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types onchange.
export class MediaQueryList extends EventTarget {
	constructor() {
		if (!constructing) {
			throw new TypeError('Illegal constructor');
		}
		super();
	}

	get media(): string {
		return lists.get(this)!.query;
	}

	get matches(): boolean {
		return lists.get(this)!.matches;
	}

	/** @deprecated Use `addEventListener('change', listener)`. */
	addListener(callback: LegacyListener): void {
		if (callback !== null) {
			this.addEventListener('change', callback as ListenerCallback);
		}
	}

	/** @deprecated Use `removeEventListener('change', listener)`. */
	removeListener(callback: LegacyListener): void {
		if (callback !== null) {
			this.removeEventListener('change', callback as ListenerCallback);
		}
	}
}

for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
	Object.defineProperty(
		MediaQueryList.prototype,
		name,
		Object.getOwnPropertyDescriptor(Node.prototype, name)!,
	);
}

export interface MediaQueryList {
	onchange: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null;
}

defineEventHandlers(MediaQueryList.prototype, ['change']);

/** A list's query and the result last reported to it. */
interface Entry {
	query: string;
	matches: boolean;
}

const lists = new WeakMap<MediaQueryList, Entry>();

/** Only `matchMedia` makes lists. */
let constructing = false;

/**
 * Evaluates media queries for one window with the css engine itself, so `matchMedia` agrees with
 * `@media` rules: a one-element style document, whose root takes `order: 1` only while the query
 * matches.
 */
class Evaluator {
	readonly #style: StyleDocument;
	readonly #root: number;
	/** Every list made by `matchMedia`, oldest first, while the page still holds it. */
	readonly #lists: WeakRef<MediaQueryList>[] = [];

	constructor(scheme: ColorScheme) {
		this.#style = new StyleDocument({ environment: { colorScheme: scheme } });
		this.#root = this.#style.tree.createElement('html', HTML_NS, []);
		this.#style.tree.insert(0, this.#root, null);
	}

	/** Whether `query` matches. One the engine can't parse is `not all`, which never does. */
	evaluate(query: string): boolean {
		const sheet = this.#style.addStyleSheet(`@media ${query} { :root { order: 1 } }`);
		try {
			return this.#style.computedStyle(this.#root).getPropertyValue('order') === '1';
		} finally {
			this.#style.removeStyleSheet(sheet);
		}
	}

	watch(list: MediaQueryList): void {
		this.#lists.push(new WeakRef(list));
	}

	/** Takes the new scheme, then fires `change` at each list whose result it flipped, oldest first. */
	setColorScheme(colorScheme: ColorScheme): void {
		this.#style.setEnvironment({ colorScheme });
		const changed: [MediaQueryList, Entry][] = [];
		for (let index = this.#lists.length - 1; index >= 0; index--) {
			const list = this.#lists[index]!.deref();
			if (list === undefined) {
				this.#lists.splice(index, 1);
				continue;
			}
			const entry = lists.get(list)!;
			const matches = this.evaluate(entry.query);
			if (matches !== entry.matches) {
				entry.matches = matches;
				changed.unshift([list, entry]);
			}
		}
		for (const [list, { query, matches }] of changed) {
			list.dispatchEvent(new MediaQueryListEvent('change', { media: query, matches }));
		}
	}
}

const evaluators = new WeakMap<object, Evaluator>();

observeColorScheme((view, scheme) => {
	evaluators.get(view)?.setColorScheme(scheme);
});

/**
 * `window.matchMedia(query)`: a new list for `query`, evaluated in `view`'s environment.
 * https://drafts.csswg.org/cssom-view/#dom-window-matchmedia
 */
export function matchMedia(view: { readonly document: object }, query: string): MediaQueryList {
	let evaluator = evaluators.get(view);
	if (!evaluator) {
		evaluator = new Evaluator(preferredColorScheme(view));
		evaluators.set(view, evaluator);
	}
	// A query that would close the rule is not a media query list, and so is `not all`.
	const media = /[{};]/.test(query) ? 'not all' : query.trim();
	const entry: Entry = { query: media, matches: media !== 'not all' && evaluator.evaluate(media) };
	constructing = true;
	let list: MediaQueryList;
	try {
		list = new MediaQueryList();
	} finally {
		constructing = false;
	}
	lists.set(list, entry);
	evaluator.watch(list);
	return list;
}
