/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */
/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments. */

import { StyleDocument, type Environment } from '@bomb.sh/css';
import type { RuntimeCapabilities } from '@bomb.sh/tty';
import { inheritNodeEventTarget, type EventOptions } from '../dom.ts';
import { hasEventListeners, type ListenerCallback } from '../events/event-target.ts';
import { defineEventHandlers } from '../events/event-handlers.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { CELL } from '../css/cell.ts';
import { setStyleEnvironment } from '../css/style-document.ts';
import type { Window } from './window.ts';

export type ColorScheme = Environment['colorScheme'];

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

/** Records a list's new result, and whether it differs from the last. */
let updateList: (list: MediaQueryList, media: string, matches: boolean) => boolean;

/**
 * A media query and whether it matches, kept current: a `change` event fires each time a change to
 * the environment, such as the terminal switching between dark and light, flips `matches`.
 * https://drafts.csswg.org/cssom-view/#the-mediaquerylist-interface
 */
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- an interface below types onchange.
export class MediaQueryList extends EventTarget {
	#media = '';
	#matches = false;

	static {
		updateList = (list, media, matches) => {
			const changed = list.#matches !== matches;
			list.#media = media;
			list.#matches = matches;
			return changed;
		};
	}

	get media(): string {
		return this.#media;
	}

	get matches(): boolean {
		return this.#matches;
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

inheritNodeEventTarget(MediaQueryList.prototype);

/** The environment each list came from. */
const owners = new WeakMap<MediaQueryList, MediaEnvironment>();

// A list with a `change` listener stays alive, as in a browser, even when the page drops it.
const { addEventListener } = MediaQueryList.prototype;
Object.defineProperty(MediaQueryList.prototype, 'addEventListener', {
	...Object.getOwnPropertyDescriptor(MediaQueryList.prototype, 'addEventListener'),
	value: function (this: MediaQueryList, ...args: Parameters<EventTarget['addEventListener']>) {
		Reflect.apply(addEventListener, this, args);
		if (`${args[0]}` === 'change' && hasEventListeners(this, 'change')) {
			owners.get(this)?.keepAlive(this);
		}
	},
});

export interface MediaQueryList {
	onchange: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null;
}

defineEventHandlers(MediaQueryList.prototype, ['change']);

/**
 * A window's media environment. It evaluates queries with the css engine itself, so that
 * `matchMedia` agrees with `@media` rules: a one-element style document, whose root takes
 * `order: 1` only while the query matches.
 */
class MediaEnvironment {
	readonly #window: Window;
	readonly #style = new StyleDocument();
	readonly #root: number;
	/** Every list made by `matchMedia`, oldest first, while the page or a listener holds it. */
	#lists: WeakRef<MediaQueryList>[] = [];
	/** The lists that had a `change` listener at the last check, held so they keep firing. */
	#listening = new Set<MediaQueryList>();
	/** Each query's result in the current environment. */
	readonly #results = new Map<string, boolean>();

	constructor(window: Window) {
		this.#window = window;
		this.#root = this.#style.tree.createElement('html', HTML_NS, []);
		this.#style.tree.insert(0, this.#root, null);
	}

	get environment(): Environment {
		return this.#style.environment;
	}

	matchMedia(query: string): MediaQueryList {
		const list = new MediaQueryList();
		// A query that would close the rule is not a media query list, and so is `not all`.
		const media = /[{};]/.test(query) ? 'not all' : query.trim();
		updateList(list, media, this.#evaluate(media));
		owners.set(list, this);
		this.#lists.push(new WeakRef(list));
		return list;
	}

	keepAlive(list: MediaQueryList): void {
		this.#listening.add(list);
	}

	/**
	 * Takes the changes, and gives them to the document's style copy, then fires `change` at each
	 * list whose result they flipped, oldest first.
	 */
	setEnvironment(changes: Partial<Environment>): void {
		this.#style.setEnvironment(changes);
		setStyleEnvironment(this.#window.document, changes);
		this.#results.clear();
		// Lists whose listeners are all gone, by removal, `once` or an aborted signal, can go.
		this.#listening = new Set(
			[...this.#listening].filter((list) => hasEventListeners(list, 'change')),
		);
		const lists = this.#lists.flatMap((ref) => ref.deref() ?? []);
		this.#lists = lists.map((list) => new WeakRef(list));
		const changed = lists.filter((list) =>
			updateList(list, list.media, this.#evaluate(list.media)),
		);
		for (const list of changed) {
			const { media, matches } = list;
			list.dispatchEvent(new MediaQueryListEvent('change', { media, matches }));
		}
	}

	/** Whether `query` matches. One the engine can't parse is `not all`, which never does. */
	#evaluate(query: string): boolean {
		if (query === 'not all') {
			return false;
		}
		let matches = this.#results.get(query);
		if (matches === undefined) {
			// Each sheet the engine compiles slows the next, even once removed, so a query compiles
			// once per environment.
			const sheet = this.#style.addStyleSheet(`@media ${query} { :root { order: 1 } }`);
			try {
				matches = this.#style.computedStyle(this.#root).getPropertyValue('order') === '1';
			} finally {
				this.#style.removeStyleSheet(sheet);
			}
			this.#results.set(query, matches);
		}
		return matches;
	}
}

const environments = new WeakMap<Window, MediaEnvironment>();

/** `window`'s media environment, made the first time it is needed. */
export function mediaEnvironment(window: Window): MediaEnvironment {
	let environment = environments.get(window);
	if (!environment) {
		environment = new MediaEnvironment(window);
		environments.set(window, environment);
	}
	return environment;
}

/**
 * Sets the color scheme `window`'s user prefers, which `prefers-color-scheme` and `light-dark()`
 * read, and says whether it changed. Until it is set, the scheme is `light`, which is what a browser
 * reports when there is no preference.
 */
export function setColorScheme(window: Window, colorScheme: ColorScheme): boolean {
	const environment = mediaEnvironment(window);
	if (environment.environment.colorScheme === colorScheme) {
		return false;
	}
	environment.setEnvironment({ colorScheme });
	return true;
}

/**
 * Sets the size of `window`'s viewport from the terminal's columns and rows, in CSS px at one cell per 8 by 16 px,
 * which `width` and `height` media queries, viewport units and `innerWidth` and `innerHeight` read. A change
 * after the first fires `resize` at the window, as a browser does.
 */
export function setViewport(
	window: Window,
	{ columns, rows }: { columns: number; rows: number },
): void {
	const environment = mediaEnvironment(window);
	const { width, height } = environment.environment;
	const next = { width: columns * CELL.width, height: rows * CELL.height };
	if (next.width === width && next.height === height) {
		return;
	}
	environment.setEnvironment(next);
	if (Number.isFinite(width)) {
		window.dispatchEvent(new Event('resize'));
	}
}

/**
 * The terminal's color scheme: what it reports, or else whether its background is dark. Undefined
 * until it has answered either.
 */
export function colorSchemeOfTheme(theme: RuntimeCapabilities['theme']): ColorScheme | undefined {
	if (theme.scheme) {
		return theme.scheme;
	}
	if (theme.background) {
		const { r, g, b } = theme.background;
		// Rec. 709 luma: a background darker than mid-gray is a dark theme.
		return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? 'dark' : 'light';
	}
	return undefined;
}
