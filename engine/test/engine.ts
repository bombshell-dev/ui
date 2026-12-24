// The merged engine through @bomb.sh/css's JS host: parse, style, and render frames, reading the grid back.
import { hostDir } from './host.ts';

export interface Engine {
	doc: any;
	x: any;
	parse(html: string): void;
	frame(ms?: number): Uint8Array;
	grid(): string;
	resize(w: number, h: number): void;
	/** Static capabilities from @bomb.sh/tty's detectTerminal(). */
	capabilities(c: { trueColor: boolean; colors: number; syncOutput: boolean; pointerShape: boolean; styledUnderline?: boolean }): void;
	/** @bomb.sh/tty CapabilityEvents (probe replies); other events are ignored. */
	update(events: readonly { type: string; key?: string; value?: unknown }[]): void;
	/** The window title, or null for the terminal's own. */
	title(s: string | null): void;
}

type Rgb = { r: number; g: number; b: number };
const TIERS: Record<string, number> = { truecolor: 0, '256': 1, '16': 2 };

const wasmDefault = new URL(process.env.ENGINE_WASM ?? '../build/engine.wasm', import.meta.url).pathname;
const hosts = new Map<string, any>();

/** cell is a cell's size in CSS px. Most tests keep 1px to a cell, so their numbers read as cells. */
export async function createEngine(w: number, h: number, wasm = wasmDefault, [cw, ch] = [1, 1]): Promise<Engine> {
	let mod = hosts.get(wasm);
	if (!mod) {
		mod = await import(`${hostDir(wasm)}/index.ts`);
		hosts.set(wasm, mod);
	}
	const doc = new mod.StyleDocument({ environment: { width: w * cw, height: h * ch } });
	const x = (globalThis as any).__mergedEngine;
	x.cellSize(cw, ch);
	if (ch !== 16) doc.addStyleSheet(`html { font-size: ${ch}px }`, { origin: 'user-agent' });
	let width = w;
	let height = h;
	if (x.viewport(w, h) < 0) throw new RangeError(`viewport ${w}x${h} is outside the engine's limits`);
	const engine: Engine = {
		doc,
		x,
		parse(html) {
			const bytes = new TextEncoder().encode(html);
			const at = x.inbuf(bytes.length);
			new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
			const st = x.parseDocument(bytes.length);
			if (st !== 0) throw new Error(`parseDocument: ${st}`);
		},
		frame(ms = 0) {
			const n = x.frame(ms);
			if (n < 0) throw new Error(`frame: ${n}`);
			return new Uint8Array(x.memory.buffer, x.outbuf(), n).slice();
		},
		grid() {
			const rows: string[] = [];
			for (let y = 0; y < height; y++) {
				let row = '';
				for (let cx = 0; cx < width; cx++) {
					if (x.cellAttr(cx, y) & 256) continue;
					row += String.fromCodePoint(x.cell(cx, y) || 32);
				}
				rows.push(row.replace(/\s+$/, ''));
			}
			while (rows.length && rows[rows.length - 1] === '') rows.pop();
			return rows.join('\n');
		},
		capabilities(c) {
			x.colorTier(c.trueColor ? 0 : c.colors >= 256 ? 1 : 2);
			x.syncOutput(c.syncOutput ? 1 : 0);
			x.pointerShapes(c.pointerShape ? 1 : 0);
			x.styledUnderlines(c.styledUnderline ? 1 : 0);
		},
		update(events) {
			for (const ev of events) {
				if (ev.type !== 'capability') continue;
				const v = ev.value;
				const rgb = (c: Rgb) => (c.r << 16) | (c.g << 8) | c.b;
				if (ev.key === 'foreground-color') x.theme(0, rgb(v as Rgb));
				else if (ev.key === 'background-color') x.theme(1, rgb(v as Rgb));
				else if (ev.key === 'colordepth') x.colorTier(TIERS[v as string] ?? 1);
				else if (ev.key === 'sync-output') x.syncOutput(v ? 1 : 0);
				else if (ev.key === 'pointer-shape') x.pointerShapes(v ? 1 : 0);
			}
		},
		title(s) {
			if (s === null) return void x.title(0, -1);
			const bytes = new TextEncoder().encode(s);
			const at = x.inbuf(bytes.length);
			new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
			x.title(at, bytes.length);
		},
		resize(nw, nh) {
			if (x.viewport(nw, nh) < 0) throw new RangeError(`viewport ${nw}x${nh} is outside the engine's limits`);
			width = nw;
			height = nh;
			doc.setEnvironment({ width: nw * cw, height: nh * ch });
		},
	};
	return engine;
}
