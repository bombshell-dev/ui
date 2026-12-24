import { PassThrough, Writable } from 'node:stream';
import { keyToAnsi, parseKey, type Cell, type Region } from '@termless/core';
import {
	createTestTerminal as createTermlessTerminal,
	type SyncTestTerminalOptions,
} from '@termless/test';

/** The parts of a `tty.WriteStream` that size the viewport. */
export interface TestTerminalOutput extends Writable {
	readonly isTTY: true;
	readonly columns: number;
	readonly rows: number;
}

export interface TestTerminal extends AsyncDisposable {
	input: PassThrough;
	output: TestTerminalOutput;
	readonly screen: Region;
	readonly title: string;
	readonly cursor: { x: number; y: number; visible: boolean | null };
	getCell(row: number, col: number): Cell;
	type(text: string): void;
	press(key: string): void;
	/** Resize the terminal and emit `resize` on the output, as a TTY does on SIGWINCH. */
	resize(cols: number, rows: number): void;
}

/* oxlint-disable bombshell-dev/exported-function-async -- Mirrors Termless's synchronous fixture. */
/** A Termless terminal with application-facing streams for in-process UI tests. */
export function createTestTerminal(options: SyncTestTerminalOptions = {}): TestTerminal {
	const terminal = createTermlessTerminal(options);
	const input = new PassThrough();
	let columns = options.cols ?? 80;
	let rows = options.rows ?? 24;
	const output = Object.defineProperties(
		new Writable({
			write(chunk: Buffer, _encoding, callback) {
				terminal.feed(chunk);
				callback();
			},
		}),
		{
			isTTY: { value: true },
			columns: { get: () => columns },
			rows: { get: () => rows },
		},
	) as TestTerminalOutput;

	// Terminal replies travel back to the application through the same input stream.
	terminal.backend.onResponse = (bytes) => {
		input.write(bytes);
	};

	return {
		input,
		output,
		get screen() {
			return terminal.screen;
		},
		get title() {
			return terminal.getTitle();
		},
		get cursor() {
			return terminal.backend.getCursor();
		},
		getCell(row, col) {
			return terminal.backend.getCell(row, col);
		},
		type(text) {
			input.write(text);
		},
		press(key) {
			const descriptor = parseKey(key);
			const encoded = terminal.backend.encodeKey(descriptor);
			input.write(encoded.length > 0 ? encoded : keyToAnsi(descriptor));
		},
		resize(cols, nextRows) {
			terminal.resize(cols, nextRows);
			columns = cols;
			rows = nextRows;
			output.emit('resize');
		},
		async [Symbol.asyncDispose]() {
			input.destroy();
			output.destroy();
			await terminal.close();
		},
	};
}
