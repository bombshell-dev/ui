/**
 * Loads a real browser app into a ui document, the way a browser would: its index.html body,
 * then its bundled entry, with ui's own globals installed. Nothing in the app is modified.
 *
 * `stubs: true` also installs minimal stand-ins for browser globals ui doesn't have yet, each
 * counting its reads, so a run gets past the first missing global and shows what else breaks.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createTestUI, type TestUI } from '../../packages/ui/test/ui.ts';
import { fps } from '../../packages/ui/src/frame-clock.ts';

export interface AppRun extends AsyncDisposable {
	ui: TestUI;
	/** Errors thrown while loading or from event listeners and timers, in order. */
	errors: unknown[];
	/** console.error and console.warn output from the app. */
	logs: string[];
	/** How many times the app read each stubbed global (stubs mode only). */
	reads: Map<string, number>;
	lines(): string[];
	screen(): string;
	type(text: string): Promise<void>;
	/** Presses at a cell, 0-based. */
	click(col: number, row: number): Promise<void>;
	/** The first cell where `text` appears on screen. */
	find(text: string): { col: number; row: number } | undefined;
	settle(ms?: number): Promise<void>;
}

export interface LoadOptions {
	name: string;
	/** The app's index.html. */
	html: string;
	cols?: number;
	rows?: number;
	stubs?: boolean;
}

const bundles = new URL('./.bundles/', import.meta.url);
let loads = 0;

export async function loadApp({ name, html, cols = 80, rows = 30, stubs = false }: LoadOptions): Promise<AppRun> {
	const ui = await createTestUI({ cols, rows, clock: fps(60) });
	const errors: unknown[] = [];
	const logs: string[] = [];
	const reads = new Map<string, number>();
	const onError = (error: unknown) => errors.push(error);
	process.on('uncaughtException', onError);
	process.on('unhandledRejection', onError);
	const { error: consoleError, warn: consoleWarn } = console;
	console.error = (...args: unknown[]) => void logs.push(args.map(String).join(' '));
	console.warn = (...args: unknown[]) => void logs.push(args.map(String).join(' '));

	const shims = ui.applyShims(globalThis);
	const restoreStubs = stubs ? installStubs(ui, reads) : () => {};

	const source = readFileSync(html, 'utf8');
	const title = /<title>([^<]*)<\/title>/i.exec(source)?.[1];
	if (title) ui.document.title = title;
	const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(source)?.[1] ?? '';
	ui.document.body!.innerHTML = body.replace(/<script[\s\S]*?<\/script>/gi, '');

	try {
		await import(`${pathToFileURL(new URL(`${name}.js`, bundles).pathname).href}?load=${loads++}`);
	} catch (error) {
		errors.push(error);
	}

	const settle = (ms = 150) => new Promise<void>((resolve) => setTimeout(resolve, ms));
	await settle(300);

	const lines = () => ui.terminal.screen.getLines().map((line) => line.trimEnd());
	const run: AppRun = {
		ui,
		errors,
		logs,
		reads,
		lines,
		screen: () => lines().join('\n').replace(/\n+$/, ''),
		async type(text) {
			ui.terminal.type(text);
			await settle();
		},
		async click(col, row) {
			ui.terminal.type(`\x1b[<0;${col + 1};${row + 1}M\x1b[<0;${col + 1};${row + 1}m`);
			await settle();
		},
		find(text) {
			const all = lines();
			for (let row = 0; row < all.length; row++) {
				const col = all[row]!.indexOf(text);
				if (col !== -1) return { col, row };
			}
			return undefined;
		},
		settle,
		async [Symbol.asyncDispose]() {
			restoreStubs();
			shims[Symbol.dispose]();
			console.error = consoleError;
			console.warn = consoleWarn;
			await ui[Symbol.asyncDispose]().catch(onError);
			process.off('uncaughtException', onError);
			process.off('unhandledRejection', onError);
		},
	};
	return run;
}

/** Stand-ins for browser globals ui lacks, each counting reads under its name. */
function installStubs(ui: TestUI, reads: Map<string, number>): () => void {
	const window = ui.window as unknown as Record<string, unknown> & EventTarget;
	const count = (name: string) => reads.set(name, (reads.get(name) ?? 0) + 1);
	const storage = () => {
		const data = new Map<string, string>();
		return {
			getItem: (key: string) => data.get(key) ?? null,
			setItem: (key: string, value: string) => void data.set(key, `${value}`),
			removeItem: (key: string) => void data.delete(key),
			clear: () => data.clear(),
			key: (i: number) => [...data.keys()][i] ?? null,
			get length() {
				return data.size;
			},
		};
	};
	let hash = '';
	const location = {
		get href() {
			return `http://localhost/${hash}`;
		},
		protocol: 'http:',
		host: 'localhost',
		hostname: 'localhost',
		origin: 'http://localhost',
		pathname: '/',
		search: '',
		get hash() {
			return hash;
		},
		set hash(value: string) {
			const next = value === '' || value.startsWith('#') ? value : `#${value}`;
			if (next === hash) return;
			hash = next;
			window.dispatchEvent(new Event('hashchange'));
		},
		assign() {},
		replace() {},
		reload() {},
	};
	const entries: unknown[] = [null];
	const history = {
		get length() {
			return entries.length;
		},
		state: null as unknown,
		scrollRestoration: 'auto',
		pushState(state: unknown) {
			entries.push(state);
			history.state = state;
		},
		replaceState(state: unknown) {
			history.state = state;
		},
		back() {},
		forward() {},
		go() {},
	};
	class Observer {
		observe() {}
		unobserve() {}
		disconnect() {}
		takeRecords() {
			return [];
		}
	}
	const stubs: Record<string, unknown> = {
		location,
		history,
		localStorage: storage(),
		sessionStorage: storage(),
		navigator: { userAgent: 'ui', language: 'en', languages: ['en'], platform: '' },
		matchMedia: (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
		getComputedStyle: (element: { style: unknown }) => element.style,
		ResizeObserver: Observer,
		IntersectionObserver: Observer,
		scrollTo: () => {},
		innerWidth: ui.terminal.output.columns * 8,
		innerHeight: ui.terminal.output.rows * 16,
		devicePixelRatio: 1,
		addEventListener: window.addEventListener.bind(window),
		removeEventListener: window.removeEventListener.bind(window),
		dispatchEvent: window.dispatchEvent.bind(window),
	};
	const restores: (() => void)[] = [];
	// CSS-in-JS libraries (emotion, styled-components) insert rules through CSSOM in production.
	const sheets = new WeakMap<object, unknown>();
	const document = ui.document as unknown as Record<string, unknown> & { querySelectorAll(s: string): Iterable<object> };
	Object.defineProperty(document, 'styleSheets', {
		configurable: true,
		get() {
			count('document.styleSheets');
			return [...document.querySelectorAll('style')].map((ownerNode) => {
				let sheet = sheets.get(ownerNode);
				if (!sheet) {
					const cssRules: { cssText: string }[] = [];
					sheet = {
						ownerNode,
						cssRules,
						insertRule(rule: string, index = 0) {
							cssRules.splice(index, 0, { cssText: rule });
							return index;
						},
						deleteRule(index: number) {
							cssRules.splice(index, 1);
						},
					};
					sheets.set(ownerNode, sheet);
				}
				return sheet;
			});
		},
	});
	restores.push(() => delete document.styleSheets);
	// Layout geometry: zeros, since ui doesn't expose its boxes to the DOM yet.
	const ElementProto = (window.Element as { prototype: Record<string, unknown> }).prototype;
	const geometry: Record<string, unknown> = {
		getBoundingClientRect: () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
		getClientRects: () => [],
		scrollIntoView: () => {},
	};
	for (const [name, value] of Object.entries(geometry)) {
		if (name in ElementProto) continue;
		Object.defineProperty(ElementProto, name, {
			configurable: true,
			get() {
				count(`Element.${name}`);
				return value;
			},
		});
		restores.push(() => delete ElementProto[name]);
	}
	for (const name of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft', 'clientWidth', 'clientHeight', 'scrollTop', 'scrollLeft', 'scrollHeight', 'scrollWidth']) {
		if (name in ElementProto) continue;
		Object.defineProperty(ElementProto, name, {
			configurable: true,
			get() {
				count(`Element.${name}`);
				return 0;
			},
			set() {},
		});
		restores.push(() => delete ElementProto[name]);
	}
	for (const target of [globalThis as Record<string, unknown>, window]) {
		for (const [name, value] of Object.entries(stubs)) {
			const previous = Object.getOwnPropertyDescriptor(target, name);
			if (target === window && name in window) continue;
			Object.defineProperty(target, name, {
				configurable: true,
				get() {
					count(name);
					return value;
				},
				set() {},
			});
			restores.push(() => {
				if (previous) Object.defineProperty(target, name, previous);
				else delete target[name];
			});
		}
	}
	return () => restores.reverse().forEach((restore) => restore());
}

export function describeError(error: unknown): string {
	if (error instanceof Error) {
		const frame = error.stack?.split('\n').find((line) => line.includes('.bundles/'))?.trim();
		return `${error.name}: ${error.message}${frame ? ` (${frame.replace(/^at /, '').replace(/\(?file:\/\/.*\.bundles\//, '').replace(/\)$/, '')})` : ''}`;
	}
	return String(error);
}
