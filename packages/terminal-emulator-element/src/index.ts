import { FitAddon, init, Terminal } from 'ghostty-web';

type Chunk = Uint8Array | string;
type WriteCallback = (error?: Error | null) => void;
type Grid = { cols: number; rows: number };
type ResizeListener = (this: BombshellTerminalEmulator, event: CustomEvent<Grid>) => void;

interface Connection {
	ready: Promise<void>;
	input: ReadableStream<Uint8Array>;
	writable: WritableStream<Chunk>;
	write(chunk: Chunk): Promise<void>;
	close(): void;
}

let loading: Promise<void> | undefined;
const encoder = new TextEncoder();

function disconnectedError(): DOMException {
	return new DOMException('Terminal is disconnected', 'InvalidStateError');
}

const Disconnected: Connection = {
	get ready() {
		return Promise.reject(disconnectedError());
	},
	get input(): never {
		throw disconnectedError();
	},
	get writable(): never {
		throw disconnectedError();
	},
	write() {
		return Promise.reject(disconnectedError());
	},
	close() {},
};

/** An interactive Ghostty screen whose cell grid follows its CSS content box. */
class TerminalEmulatorElement extends HTMLElement {
	declare addEventListener: ((
		type: 'resize',
		listener: ResizeListener,
		options?: boolean | AddEventListenerOptions,
	) => void) &
		HTMLElement['addEventListener'];
	declare removeEventListener: ((
		type: 'resize',
		listener: ResizeListener,
		options?: boolean | EventListenerOptions,
	) => void) &
		HTMLElement['removeEventListener'];

	#root = this.attachShadow({ mode: 'open', delegatesFocus: true });
	#metrics: HTMLSpanElement;
	#connection = Disconnected;
	#cols = 0;
	#rows = 0;

	constructor() {
		super();
		this.#root.innerHTML = `
			<style>
				:host {
					display: block;
					min-width: 0;
					height: 20rem;
					font-family: monospace;
					color: #eee;
					background-color: #141414;
				}
				.viewport { position: relative; width: 100%; height: 100%; overflow: hidden; }
				.metrics { position: absolute; visibility: hidden; width: max-content; line-height: normal; }
			</style>
			<span class="metrics" aria-hidden="true">M</span>`;
		this.#metrics = this.#root.querySelector('span')!;
	}

	get cols(): number {
		return this.#cols;
	}

	get rows(): number {
		return this.#rows;
	}

	/** Resolves after Ghostty opens and measures the available space. */
	get ready(): Promise<void> {
		return this.#connection.ready;
	}

	/** Terminal input bytes, including key presses, paste and terminal replies. */
	get input(): ReadableStream<Uint8Array> {
		return this.#connection.input;
	}

	/** Pipe application output into the current screen. */
	get writable(): WritableStream<Chunk> {
		return this.#connection.writable;
	}

	write(chunk: Chunk): Promise<void>;
	write(chunk: Chunk, callback: WriteCallback): void;
	write(chunk: Chunk, callback?: WriteCallback): Promise<void> | void {
		const written = this.#connection.write(chunk);
		if (!callback) return written;
		void written.then(() => callback(), callback);
	}

	connectedCallback(): void {
		const lifetime = new AbortController();
		const { signal } = lifetime;
		let incoming: ReadableStreamDefaultController<Uint8Array> | undefined;
		const input = new ReadableStream<Uint8Array>({
			start(controller) {
				incoming = controller;
			},
			cancel() {
				incoming = undefined;
			},
		});
		const opening = this.#open(signal, (data) => incoming?.enqueue(encoder.encode(data)));
		const ready = opening.then(() => {});
		const write = async (chunk: Chunk): Promise<void> => {
			const terminal = await opening;
			signal.throwIfAborted();
			terminal.write(chunk);
		};
		const writable = new WritableStream<Chunk>({
			start(controller) {
				signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
			},
			write,
		});
		this.#connection = {
			ready,
			input,
			writable,
			write,
			close() {
				if (!signal.aborted) incoming?.close();
				lifetime.abort();
			},
		};
		void ready.catch((error: unknown) => {
			if (!signal.aborted) {
				incoming?.error(error);
				lifetime.abort(error);
			}
		});
	}

	disconnectedCallback(): void {
		this.#connection.close();
		this.#connection = Disconnected;
		this.#cols = 0;
		this.#rows = 0;
	}

	async #open(signal: AbortSignal, onData: (data: string) => void): Promise<Terminal> {
		await (loading ??= init().catch((error: unknown) => {
			loading = undefined;
			throw error;
		}));
		signal.throwIfAborted();

		const style = getComputedStyle(this);
		const terminal = new Terminal({
			fontFamily: style.fontFamily,
			fontSize: Number.parseFloat(style.fontSize),
			theme: { foreground: style.color, background: style.backgroundColor },
		});
		const viewport = this.ownerDocument.createElement('div');
		viewport.className = 'viewport';
		const fit = new FitAddon();
		const resize = (): void => {
			terminal.options.fontFamily = style.fontFamily;
			terminal.options.fontSize = Number.parseFloat(style.fontSize);
			const grid = fit.proposeDimensions();
			if (!grid || (grid.cols === this.#cols && grid.rows === this.#rows)) return;
			terminal.resize(grid.cols, grid.rows);
			this.#cols = grid.cols;
			this.#rows = grid.rows;
			this.dispatchEvent(new CustomEvent('resize', { detail: grid }));
		};
		const observer = new ResizeObserver(resize);
		// Two font families can have identical cell dimensions.
		const attributes = new MutationObserver(resize);
		signal.addEventListener(
			'abort',
			() => {
				observer.disconnect();
				attributes.disconnect();
				terminal.dispose();
				viewport.remove();
			},
			{ once: true },
		);
		terminal.loadAddon(fit);
		terminal.onData(onData);
		terminal.open(viewport);
		// Ghostty focuses the mount again on the next task. Attach it afterwards
		// so opening a demo never takes focus from another terminal or control.
		await new Promise<void>((resolve) => setTimeout(resolve, 0));
		signal.throwIfAborted();
		this.#root.append(viewport);
		terminal.textarea?.setAttribute('tabindex', '-1');
		observer.observe(viewport);
		observer.observe(this.#metrics);
		attributes.observe(this, { attributes: true, attributeFilter: ['class', 'style'] });
		this.ownerDocument.fonts.addEventListener(
			'loadingdone',
			() => {
				const { renderer, wasmTerm } = terminal;
				if (renderer && wasmTerm) {
					renderer.remeasureFont();
					renderer.render(wasmTerm, true, terminal.getViewportY(), terminal);
				}
				resize();
			},
			{ signal },
		);
		resize();
		signal.throwIfAborted();
		return terminal;
	}
}

const registered = globalThis.customElements?.get('bombshell-terminal-emulator') as
	| typeof TerminalEmulatorElement
	| undefined;

export type BombshellTerminalEmulator = TerminalEmulatorElement;
/** The same constructor is shared by demos bundled separately on one page. */
export const BombshellTerminalEmulator = registered ?? TerminalEmulatorElement;
