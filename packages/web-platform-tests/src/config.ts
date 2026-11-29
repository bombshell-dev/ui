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
	/** Create a fresh implementation document for each upstream source file and URL variant. */
	createDocument(): TDocument;
	/** Attach the fixture window to the document's event path before scripts run. */
	connectWindow?(document: TDocument, window: EventTarget): void;
	/** Dispatch host events, including trusted lifecycle events and load's document target. */
	dispatchEvent?(
		target: EventTarget,
		options: { event: Event; isTrusted: boolean; target?: EventTarget },
	): boolean;
	/** Create the native input dispatcher used by testdriver Actions and send_keys. */
	createNativeDispatch?(document: TDocument): (event: WPTKeyboardEvent) => void;
	/** Determine focusability before send_keys focuses its target and runs focus handlers. */
	isFocusable?(element: unknown): boolean;
	/** Source paths whose keyboard tests may use send_keys without layout information. */
	sendKeysWithoutLayout?: readonly string[];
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
