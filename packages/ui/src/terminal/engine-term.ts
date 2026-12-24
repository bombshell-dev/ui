/* oxlint-disable bombshell-dev/exported-function-async -- Rendering is synchronous. */
import * as css from '@bomb.sh/css';
import type { InputEvent, TerminalInfo } from '@bomb.sh/tty';
import { mirrorOf, takeAnyCss } from '../dom/selectors.ts';
import {
	type Document,
	type Element,
	getActiveElement,
	HTMLInputElement,
	type Node,
} from '../dom.ts';
import { StyleDeclaration } from '../css/style.ts';
import { stylesheet } from '../css/user-agent.css.ts';

/** What the merged engine exports beside `@bomb.sh/css`'s own functions. */
interface Engine {
	readonly memory: { readonly buffer: ArrayBuffer };
	inbuf(capacity: number): number;
	outbuf(): number;
	viewport(columns: number, rows: number): number;
	cellSize(width: number, height: number): number;
	frame(milliseconds: number): number;
	animRunning(): number;
	hit(x: number, y: number): number;
	pointer(x: number, y: number): void;
	caret(node: number, offset: number): number;
	theme(which: 0 | 1, rgb: number): number;
	title(address: number, length: number): number;
	colorTier(tier: number): number;
	syncOutput(on: number): number;
	pointerShapes(on: number): void;
	styledUnderlines(on: number): number;
}

interface Host {
	engineOf(style: css.StyleDocument): Engine;
	sharedProperties(): { readonly names: readonly string[] };
}

/**
 * How a document is laid out. `css` is a browser's model: elements have their usual display, and a cell is 8 by 16px.
 * `flex` is the model ui has on tty, to compare the two renderers: every box is a flex row as wide as its content, and
 * 1px is one cell.
 */
export type LayoutModel = 'css' | 'flex';

const FLEX_MODEL = `
	* { display: flex; align-items: flex-start; border-width: 1px; font-size: 1px; line-height: 1px }
	html { width: fit-content; white-space: pre-wrap }
	html, body { height: auto }
	head, title, template, svg { display: none }
	span { display: inline }
	input, textarea, select, button { width: auto; height: auto; padding: 0; background-color: transparent; text-align: start }
	button, input { color: inherit }
	${Object.entries(stylesheet)
		.map(([selector, declarations]) => `${selector} { ${declarations} }`)
		.join('\n')}
`;

// Hosts of xterm.js, which draws underlines in their own color but goes by a terminfo entry that doesn't say so.
const COLORED_UNDERLINES = new Set(['claude-desktop', 'vscode']);

const TIERS = { truecolor: 0, '256': 1, '16': 2 } as const;
const STATUS = ['', 'out of memory', 'input too large', 'unsupported', 'invalid selector'];

export interface EngineTerm {
	/** The bytes that bring the terminal up to date with the document, given the nodes that changed. */
	render(title: string | null, changes?: ReadonlySet<Node>): Uint8Array;
	/** Moves the pointer, whose shape follows the cell it is over. */
	pointer(position: { x: number; y: number }): void;
	readonly animating: boolean;
	/** Whether the terminal has reported its background, which translucent colors are drawn over. */
	readonly themed: boolean;
	/** Whether a frame has been rendered. */
	readonly drawn: boolean;
	resize(size: { width: number; height: number }): void;
	/** Takes in what the terminal reports of itself. Returns whether that can change the screen. */
	update(events: readonly InputEvent[]): boolean;
	elementFromPoint(x: number, y: number): Element | null;
}

export interface EngineTermOptions {
	width: number;
	height: number;
	terminfo: TerminalInfo;
	model: LayoutModel;
}

/** Draws `document` with the merged engine, or `undefined` when `@bomb.sh/css` is only the css engine. */
export function createEngineTerm(
	document: Document,
	{ width, height, terminfo, model }: EngineTermOptions,
): EngineTerm | undefined {
	const { engineOf, sharedProperties } = css as Partial<Host>;
	if (engineOf === undefined || sharedProperties === undefined) {
		return undefined;
	}
	takeAnyCss(document);
	StyleDeclaration.defineProperties(sharedProperties().names);
	const mirror = mirrorOf(document);
	const engine = engineOf(mirror.style);
	const cell = model === 'css' ? { width: 8, height: 16 } : { width: 1, height: 1 };
	const start = performance.now();
	engine.cellSize(cell.width, cell.height);
	if (model === 'flex') {
		mirror.style.addStyleSheet(FLEX_MODEL, { origin: 'user' });
	}

	const { capabilities } = terminfo;
	engine.colorTier(capabilities.trueColor ? 0 : capabilities.colors >= 256 ? 1 : 2);
	engine.syncOutput(Number(capabilities.syncOutput));
	engine.pointerShapes(Number(capabilities.pointerShape));
	engine.styledUnderlines(
		Number(capabilities.styledUnderline || COLORED_UNDERLINES.has(process.env.TERM_PROGRAM ?? '')),
	);

	const resize = (size: { width: number; height: number }): void => {
		if (engine.viewport(size.width, size.height) < 0) {
			throw new EngineError(`A ${size.width} by ${size.height} viewport is too large`);
		}
		mirror.style.setEnvironment({
			width: size.width * cell.width,
			height: size.height * cell.height,
		});
	};
	resize({ width, height });
	let drawn = false;
	let themed = false;

	return {
		resize,
		get themed() {
			return themed;
		},
		get drawn() {
			return drawn;
		},
		pointer({ x, y }) {
			engine.pointer(x, y);
		},
		render(title, changes = new Set()) {
			for (const node of changes) {
				if (node instanceof HTMLInputElement) {
					mirror.style.tree.setValue(mirror.idOf(node), node.value);
				}
			}
			mirror.syncStyleSheets();
			const active = getActiveElement(document);
			const caret = active instanceof HTMLInputElement ? caretOf(active) : null;
			if (caret === null) {
				engine.caret(-1, 0);
			} else {
				engine.caret(mirror.idOf(active!), caret);
			}
			if (title === null) {
				engine.title(0, -1);
			} else {
				const bytes = new TextEncoder().encode(title);
				const address = engine.inbuf(bytes.length);
				new Uint8Array(engine.memory.buffer, address, bytes.length).set(bytes);
				engine.title(address, bytes.length);
			}
			const length = engine.frame(performance.now() - start);
			if (length < 0) {
				throw new EngineError(`Failed to render: ${STATUS[-length] ?? `status ${-length}`}`);
			}
			drawn = true;
			return new Uint8Array(engine.memory.buffer, engine.outbuf(), length).slice();
		},
		get animating() {
			return engine.animRunning() !== 0;
		},
		update(events) {
			let repaint = false;
			for (const event of events) {
				if (event.type !== 'capability') continue;
				const { key, value } = event as { key: string; value: unknown };
				if (key === 'foreground-color') engine.theme(0, rgb(value));
				else if (key === 'background-color') {
					engine.theme(1, rgb(value));
					themed = true;
				} else if (key === 'colordepth') engine.colorTier(TIERS[value as keyof typeof TIERS] ?? 1);
				else if (key === 'sync-output') engine.syncOutput(Number(value));
				else if (key === 'pointer-shape') engine.pointerShapes(Number(value));
				repaint ||= key.endsWith('ground-color') || key === 'colordepth';
			}
			return repaint;
		},
		elementFromPoint(x, y) {
			const id = engine.hit(x, y);
			return id > 0 ? mirror.nodeOf(id) : null;
		},
	};
}

/** Where the caret is in a focused text field, in code points, or null when it has none. */
function caretOf(input: HTMLInputElement): number | null {
	const { selectionStart, selectionEnd, selectionDirection, value } = input;
	if (selectionStart === null) {
		return null;
	}
	const offset = selectionDirection === 'backward' ? selectionStart : selectionEnd!;
	return Array.from(value.slice(0, offset)).length;
}

class EngineError extends Error {
	override name = 'EngineError';
}

function rgb(value: unknown): number {
	const { r, g, b } = value as { r: number; g: number; b: number };
	return (r << 16) | (g << 8) | b;
}
