/** Source globs select files; arrays select original WPT names within each file. */
export type WPTSelectors = Readonly<Record<string, true | readonly (string | RegExp)[]>>;

export interface WPTKeyboardEvent {
	type: 'keydown' | 'keyup';
	key: string;
	code?: string;
	location?: number;
	repeat?: boolean;
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
}

export interface WPTConfig<TDocument = unknown> {
	/** Initialize and return the supplied worker global with a fresh associated document. */
	createWindow(scope: object): EventTarget & { readonly document: TDocument };
	/** Dispatch host events, including trusted lifecycle events and load's document target. */
	dispatchEvent?(
		target: EventTarget,
		options: { event: Event; isTrusted: boolean; target?: EventTarget },
	): boolean;
	/** Create the native input dispatcher used by testdriver Actions and send_keys. */
	createNativeDispatch?(document: TDocument): (event: WPTKeyboardEvent) => void;
	/** Determine focusability before send_keys focuses its target and runs focus handlers. */
	isFocusable?(element: unknown): boolean;
	/** The computed role of an element, as WebDriver's Get Computed Role gives it, for testdriver's `get_computed_role`. */
	computedRole?(element: unknown): string;
	/** DOM constructors and other implementation bindings exposed to upstream scripts. */
	globals?: Record<string, unknown>;
	include?: WPTSelectors;
	exclude?: WPTSelectors;
	/**
	 * Excluded cases that run for their shared state, but we don't wait for.
	 * Maps exact source paths to arrays of original case names.
	 */
	forceTimeout?: Readonly<Record<string, readonly string[]>>;
	/** Maximum execution time per source variant, in milliseconds. Defaults to 15 seconds. */
	timeout?: number;
}

/** Invalid framework or feature selection. */
export class CompatibilityConfigurationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'CompatibilityConfigurationError';
	}
}
