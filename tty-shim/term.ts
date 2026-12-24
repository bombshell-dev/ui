// @bomb.sh/tty's createTerm() on the Zena engine, for running tty's own tests against it. Each render() rebuilds the
// op stream as a DOM tree with inline CSS that reproduces Clay's layout model, then lets the engine style, lay out,
// paint and diff it. Swapped in for tty's term.ts by an import map; tty's ops.ts and tests run unmodified.
import { createEngine } from '../engine/test/engine.ts';

interface SizingAxis {
	type: 'fit' | 'grow' | 'percent' | 'fixed';
	min?: number;
	max?: number;
	value?: number;
}
type Color = number | string;
type Side = number | { width: number; color?: Color; bg?: Color };
// deno-lint-ignore no-explicit-any
type Op = any;

export interface BoundingBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface TermOptions {
	width: number;
	height: number;
	// deno-lint-ignore no-explicit-any
	terminfo?: any;
}

export interface RenderOptions {
	mode?: 'line';
	row?: number;
	pointer?: { x: number; y: number; down: boolean };
	deltaTime?: number;
	title?: string;
}

const OPEN = 0x02;
const TEXT = 0x03;
const CLOSE = 0x04;
const REPLAY = 0x05;
// tty packs a frame's directives into a fixed transfer buffer; the shim keeps the same limit on a frame's text so a
// render that would overflow it throws before it changes anything.
const TRANSFER_BUDGET = 2 * 1024 * 1024;
const utf8 = new TextEncoder();

const HTML = 'http://www.w3.org/1999/xhtml';
const attr = (n: string, v: string) => ({ name: n, namespace: null, prefix: null, localName: n, value: v });

// Clay's defaults: a left-to-right row whose children fit their content, aligned top-left, never stretched.
const SHEET = `
* { box-sizing: border-box; margin: 0 }
html { display: flex; align-items: flex-start }
.f { display: flex; flex-direction: row; align-items: flex-start; position: relative }
.b { display: block; position: relative }
.i { display: inline }
.t { display: block; white-space: pre-wrap }
a { color: inherit; cursor: inherit; text-decoration: none }
`;

function css(c: Color): string {
	if (typeof c === 'string') return c;
	let a = (c >>> 24) & 255;
	return `rgb(${(c >> 16) & 255} ${(c >> 8) & 255} ${c & 255} / ${(a / 255).toFixed(4)})`;
}

const TEXT_ATTRS: [number, string][] = [
	[0x01, 'font-weight: bold'],
	[0x04, 'font-style: italic'],
	[0x08, 'text-decoration-line: underline'],
	[0x40, 'text-decoration-line: line-through'],
];

const UNDERLINES = new Set(['solid', 'double', 'dotted', 'dashed', 'wavy']);

const POINT: Record<string, [number, number]> = {
	'left-top': [0, 0], 'left-center': [0, 50], 'left-bottom': [0, 100],
	'center-top': [50, 0], 'center-center': [50, 50], 'center-bottom': [50, 100],
	'right-top': [100, 0], 'right-center': [100, 50], 'right-bottom': [100, 100],
};

// One sizing axis as CSS, given whether it is the parent flex's main axis (null: the parent isn't a flex container).
function axis(s: SizingAxis | undefined, dim: 'width' | 'height', main: boolean | null): string[] {
	let out: string[] = [];
	if (!s) return out;
	let lim = (min?: number, max?: number) => {
		if (min) out.push(`min-${dim}: ${min}px`);
		if (max) out.push(`max-${dim}: ${max}px`);
	};
	if (s.type === 'fixed') {
		out.push(`${dim}: ${s.value}px`);
		if (main) out.push('flex-shrink: 0');
	} else if (s.type === 'percent') {
		out.push(`${dim}: ${(s.value ?? 0) * 100}%`);
		if (main) out.push('flex-shrink: 0');
	} else if (s.type === 'grow') {
		if (main === true) out.push('flex: 1 1 0px');
		else if (main === false) out.push('align-self: stretch');
		else out.push(`${dim}: 100%`);
		lim(s.min, s.max);
	} else lim(s.min, s.max);
	return out;
}

interface Frame {
	node: number;
	kind: 'flex' | 'block' | 'inline';
	row: boolean;
}

// tty's output layer, kept as tty has it: a front buffer of cells, diffed per frame, each style change written as a
// reset and then one sequence per attribute. Only the cells come from the engine.
interface Cell {
	ch: string;
	fg: number;
	bg: number;
	at: number;
	/** The underline's color, 0 for the glyph's, and the link's target. */
	ul: number;
	link: string;
}
// What the front buffer holds before the first frame: nothing on screen is known, so every cell is written.
const BLANK: Cell = { ch: '', fg: -1, bg: -1, at: 0, ul: 0, link: '' };
const PALETTE = 0x100;
const CUBE = [0, 95, 135, 175, 215, 255];

function xterm256(rgb: number): number {
	let r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
	let near = (v: number) => CUBE.reduce((best, c, i) => Math.abs(c - v) < Math.abs(CUBE[best]! - v) ? i : best, 0);
	let [ri, gi, bi] = [near(r), near(g), near(b)];
	let dist = (x: number, y: number, z: number) => (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2;
	let cube = 16 + 36 * ri + 6 * gi + bi;
	let dc = dist(CUBE[ri]!, CUBE[gi]!, CUBE[bi]!);
	let gl = Math.max(0, Math.min(23, Math.round(((r + g + b) / 3 - 8) / 10)));
	let gv = 8 + 10 * gl;
	return dist(gv, gv, gv) < dc ? 232 + gl : cube;
}

function colorSeq(c: number, bg: boolean, truecolor: boolean): string {
	if (c === 0 || c === 1 || c === 2 || c === 3) return '';
	if ((c >>> 24) === 0 && (c & PALETTE) !== 0) {
		let n = c & 15;
		let base = n < 8 ? (bg ? 40 : 30) + n : (bg ? 100 : 90) + n - 8;
		return `\x1b[${base}m`;
	}
	let rgb = c & 0xffffff;
	if (truecolor) return `\x1b[${bg ? 48 : 38};2;${(rgb >> 16) & 255};${(rgb >> 8) & 255};${rgb & 255}m`;
	return `\x1b[${bg ? 48 : 38};5;${xterm256(rgb)}m`;
}

function lineSeq(c: number, truecolor: boolean): string {
	if (c === 0) return '';
	if ((c >>> 24) === 0) return `\x1b[58:5:${c & 15}m`;
	let rgb = c & 0xffffff;
	if (truecolor) return `\x1b[58:2::${(rgb >> 16) & 255}:${(rgb >> 8) & 255}:${rgb & 255}m`;
	return `\x1b[58:5:${xterm256(rgb)}m`;
}

function styleSeq(c: Cell, truecolor: boolean): string {
	let s = '';
	if (c.at & 1) s += '\x1b[1m';
	if (c.at & 2) s += '\x1b[3m';
	if (c.at & 4) {
		let style = (c.at >> 5) & 7;
		s += (style ? `\x1b[4:${style}m` : '\x1b[4m') + lineSeq(c.ul, truecolor);
	}
	if (c.at & 16) s += '\x1b[7m';
	if (c.at & 8) s += '\x1b[9m';
	if (c.at & 4096) s += '\x1b[53m';
	return s + colorSeq(c.fg, false, truecolor) + colorSeq(c.bg, true, truecolor);
}

const sameStyle = (a: Cell, b: Cell) => a.fg === b.fg && a.bg === b.bg && a.ul === b.ul && (a.at & 4351) === (b.at & 4351);

export async function createTerm(options: TermOptions) {
	let e = await createEngine(options.width, options.height);
	let x = e.x;
	let t = e.doc.tree;
	e.doc.addStyleSheet(SHEET);
	let html = t.createElement('html', HTML, []);
	t.insert(0, html, null);
	let size = (w: number, h: number) => t.setAttribute(html, attr('style', `width: ${w}px; height: ${h}px`));
	let w = options.width;
	let h = options.height;
	size(w, h);
	let caps = options.terminfo?.capabilities ?? { trueColor: false, colors: 256, syncOutput: false, pointerShape: false };
	let truecolor = !!caps.trueColor;
	x.styledUnderlines(caps.styledUnderline ? 1 : 0);
	let syncOutput = !!caps.syncOutput;
	let front: Cell[] = [];
	let blankFront = () => {
		front = Array.from({ length: w * h }, () => BLANK);
	};
	blankFront();
	// The first caret the ops declare, and whether the last frame left the cursor showing.
	let caret: { node: number; offset: number } | null = null;
	let cursorShown = false;
	// The last completed frame's directives with its replays spliced in, and each element's [start, end) in them: what
	// a replay in the next frame stands for.
	let lastOps: Op[] = [];
	let ranges = new Map<string, [number, number]>();
	let nextRanges = new Map<string, [number, number]>();
	let currentInfo: object | null = null;
	let ids = new Map<string, number>();
	let idOf = new Map<number, string>();
	let top: number[] = [];
	let now = 0;
	let hovered = new Set<string>();
	let wasDown = false;
	let pressed = new Set<string>();

	// Splices each replay's directives from the last completed frame in, and checks the frame fits, before anything
	// changes: a render that throws leaves the last frame, its replays and the pointer state as they were.
	function expand(input: Op[]): Op[] {
		let ops: Op[] = [];
		for (let op of input) {
			if (op.directive !== REPLAY) {
				ops.push(op);
				continue;
			}
			let { offset, length } = op;
			if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length <= 0 || offset + length > lastOps.length) {
				throw new RangeError(`replay [${offset}, +${length}) is outside the render it came from; obtain a fresh replay from the latest result.info.get(id)`);
			}
			for (let i = offset; i < offset + length; i++) ops.push(lastOps[i]!);
		}
		let bytes = 0;
		for (let op of ops) if (op.directive === TEXT) bytes += utf8.encode(op.content).length;
		if (bytes > TRANSFER_BUDGET) {
			throw new RangeError(`transfer buffer capacity exceeded while packing frame text (${bytes} bytes); render a smaller visible slice or reduce frame content`);
		}
		return ops;
	}

	function build(ops: Op[]) {
		caret = null;
		for (let c of top) t.remove(c);
		top = [];
		ids.clear();
		idOf.clear();
		let stack: Frame[] = [{ node: html, kind: 'flex', row: true }];
		let opened: [string | undefined, number][] = [];
		nextRanges = new Map();
		for (let [index, op] of ops.entries()) {
			let parent = stack[stack.length - 1]!;
			if (op.directive === OPEN) {
				opened.push([op.id, index]);
				let { node, frame } = element(op, parent);
				t.insert(parent.node, node, null);
				if (parent.node === html) top.push(node);
				if (op.id) {
					ids.set(op.id, node);
					idOf.set(node, op.id);
				}
				stack.push(frame);
			} else if (op.directive === TEXT) {
				let n = textNode(op, parent);
				t.insert(parent.node, n, null);
				if (parent.node === html) top.push(n);
			} else if (op.directive === CLOSE) {
				if (stack.length > 1) stack.pop();
				let top = opened.pop();
				if (top && top[0] !== undefined) nextRanges.set(top[0], [top[1], index + 1]);
			}
		}
	}

	function element(op: Op, parent: Frame) {
		let l = op.layout ?? {};
		let inFlow = parent.kind === 'block' || parent.kind === 'inline';
		let kind: Frame['kind'] = l.display === 'block' || (l.display === 'inline' && !inFlow)
			? 'block'
			: l.display === 'inline'
			? 'inline'
			: 'flex';
		let row = l.direction !== 'ttb';
		let s: string[] = [];
		let main = parent.kind === 'flex' ? parent.row : null;
		if (kind !== 'inline') {
			s.push(...axis(l.width, 'width', main === null ? null : main));
			s.push(...axis(l.height, 'height', main === null ? null : !main));
			let p = l.padding ?? {};
			for (let k of ['left', 'right', 'top', 'bottom']) if (p[k]) s.push(`padding-${k}: ${p[k]}px`);
		}
		if (kind === 'flex') {
			if (!row) s.push('flex-direction: column');
			if (l.gap) s.push(`${row ? 'column' : 'row'}-gap: ${l.gap}px`);
			let ax = { left: 'flex-start', center: 'center', right: 'flex-end' }[l.alignX as string];
			let ay = { top: 'flex-start', center: 'center', bottom: 'flex-end' }[l.alignY as string];
			if (ax) s.push(`${row ? 'justify-content' : 'align-items'}: ${ax}`);
			if (ay) s.push(`${row ? 'align-items' : 'justify-content'}: ${ay}`);
		}
		if (op.color !== undefined) s.push(`color: ${css(op.color)}`);
		if (op.bg !== undefined) s.push(`background-color: ${css(op.bg)}`);
		if (op.whiteSpace) s.push(`white-space: ${op.whiteSpace}`);
		if (op.textAlign) s.push(`text-align: ${op.textAlign}`);
		if (op.cursor) s.push(`cursor: ${op.cursor}`);
		let b = op.border;
		if (b && kind !== 'inline') {
			for (let k of ['left', 'right', 'top', 'bottom']) {
				let side = b[k] as Side | undefined;
				if (side === undefined) continue;
				let width = typeof side === 'number' ? side : side.width;
				let color = (typeof side === 'object' && side.color) || b.color;
				if (width) s.push(`border-${k}: ${width}px solid${color !== undefined ? ` ${css(color)}` : ''}`);
			}
		}
		let r = op.cornerRadius;
		if (r) s.push(`border-radius: ${r.tl ?? 0}px ${r.tr ?? 0}px ${r.br ?? 0}px ${r.bl ?? 0}px`);
		if (op.clip?.horizontal) s.push('overflow-x: clip');
		if (op.clip?.vertical) s.push('overflow-y: clip');
		let f = op.floating;
		if (f && f.attachTo && f.attachTo !== 'none') {
			let [ex, ey] = POINT[f.attachPoints?.element ?? 'left-top']!;
			let [px, py] = POINT[f.attachPoints?.parent ?? 'left-top']!;
			s.push(f.attachTo === 'root' ? 'position: fixed' : 'position: absolute');
			s.push(`left: ${px}%`, `top: ${py}%`);
			s.push(`translate: calc(${-ex}% + ${f.x ?? 0}px) calc(${-ey}% + ${f.y ?? 0}px)`);
			if (f.zIndex) s.push(`z-index: ${f.zIndex}`);
			if (f.pointerCaptureMode === 'passthrough') s.push('pointer-events: none');
		}
		let node = t.createElement('div', HTML, [
			attr('class', { flex: 'f', block: 'b', inline: 'i' }[kind]),
			attr('style', s.join('; ')),
			...(op.id ? [attr('id', op.id)] : []),
		]);
		return { node, frame: { node, kind, row } };
	}

	function textNode(op: Op, parent: Frame) {
		let s: string[] = [];
		if (op.color !== undefined) s.push(`color: ${css(op.color)}`);
		if (op.bg !== undefined) s.push(`background-color: ${css(op.bg)}`);
		for (let [bit, decl] of TEXT_ATTRS) if ((op.attrs ?? 0) & bit) s.push(decl);
		if (parent.kind === 'flex' && op.wrap) s.push('white-space: pre');
		if (op.underline) {
			if (!UNDERLINES.has(op.underline)) throw new TypeError(`invalid underline style: "${op.underline}"`);
			s.push(`text-decoration-line: underline${(op.attrs ?? 0) & 0x40 ? ' line-through' : ''}`, `text-decoration-style: ${op.underline}`);
		}
		if (op.underlineColor !== undefined) s.push(`text-decoration-color: ${css(op.underlineColor)}`);
		let el = t.createElement(op.href ? 'a' : 'span', HTML, [
			attr('class', parent.kind === 'flex' ? 't' : 'i'),
			attr('style', s.join('; ')),
			...(op.href ? [attr('href', op.href)] : []),
		]);
		let tn = t.createText(op.content);
		t.insert(el, tn, null);
		if (op.caret !== undefined && !caret) caret = { node: tn, offset: op.caret };
		return el;
	}

	function cells(): Cell[] {
		let targets = new Map([[0, '']]);
		let target = (k: number) => {
			if (!targets.has(k)) targets.set(k, new TextDecoder().decode(Uint8Array.from({ length: x.linkSize(k) }, (_, i) => x.linkChar(k, i))));
			return targets.get(k)!;
		};
		let out: Cell[] = [];
		for (let cy = 0; cy < h; cy++) {
			for (let cx = 0; cx < w; cx++) {
				let cp = x.cell(cx, cy);
				let glyph = cp ? String.fromCodePoint(cp) : ' ';
				for (let k = 0; k < x.cellMarks(cx, cy); k++) glyph += String.fromCodePoint(x.cellMark(cx, cy, k));
				out.push({ ch: glyph, fg: x.cellFg(cx, cy), bg: x.cellBg(cx, cy), at: x.cellAttr(cx, cy), ul: x.cellLine(cx, cy), link: target(x.cellLink(cx, cy)) });
			}
		}
		return out;
	}

	// The terminal row (1-based) the grid's top row is drawn at, as tty's `row` render option sets it.
	let rowOrigin = 1;

	function encode(next: Cell[], line: boolean): string {
		let out = '';
		let cur: Cell | null = null;
		let open = '';
		let link = (target: string) => {
			if (target !== open) out += `\x1b]8;;${target}\x1b\\`;
			open = target;
		};
		let pen = (c: Cell) => {
			if (cur && sameStyle(cur, c)) return;
			out += '\x1b[0m' + styleSeq(c, truecolor);
			cur = c;
		};
		for (let cy = 0; cy < h; cy++) {
			if (line) {
				link('');
				if (cy > 0) out += '\n';
				cur = null;
			}
			let at = -1;
			for (let cx = 0; cx < w; cx++) {
				let i = cy * w + cx;
				let c = next[i]!;
				if (c.at & 256) continue;
				let p = front[i]!;
				if (!line && c.ch === p.ch && c.link === p.link && sameStyle(c, p)) continue;
				if (!line && at !== cx) out += `\x1b[${cy + rowOrigin};${cx + 1}H`;
				link(c.link);
				pen(c);
				out += c.ch;
				// After a wide character tty repositions instead of trusting the terminal's advance.
				at = cx + 1;
			}
		}
		link('');
		front = next;
		return out;
	}

	function bounds(node: number): BoundingBox {
		return { x: x.boxX(node), y: x.boxY(node), width: x.boxW(node), height: x.boxH(node) };
	}

	// The ids of the element under the pointer and its ancestors, innermost first.
	function idsAt(px: number, py: number): string[] {
		let out: string[] = [];
		for (let n = x.hit(px, py); n >= 0; n = x.nodeParent(n)) {
			let id = idOf.get(n);
			if (id) out.push(id);
		}
		return out;
	}

	return {
		render(input: Op[], opts: RenderOptions = {}) {
			let ops = expand(input);
			let row = opts.row ?? 1;
			if (!Number.isInteger(row) || row < 1) throw new RangeError(`row must be a positive integer, got ${row}`);
			if (row !== rowOrigin) {
				rowOrigin = row;
				blankFront();
			}
			build(ops);
			now += opts.deltaTime ? opts.deltaTime * 1000 : 0;
			e.title(opts.title || null);
			let events: { type: string; id: string }[] = [];
			if (opts.pointer) x.pointer(opts.pointer.x, opts.pointer.y);
			x.caret(caret ? caret.node : -1, caret ? caret.offset : 0);
			e.frame(now);
			let line = opts.mode === 'line';
			let text = encode(cells(), line);
			if (!line) {
				let at = x.caretAt();
				if (at >= 0) {
					text += `\x1b[${(at >> 16) + rowOrigin};${(at & 0xffff) + 1}H\x1b[?25h`;
					cursorShown = true;
				} else if (cursorShown) {
					text += '\x1b[?25l';
					cursorShown = false;
				}
			}
			if (syncOutput && !line && text) text = `\x1b[?2026h${text}\x1b[?2026l`;
			let output = new TextEncoder().encode(text);
			let over = new Set(opts.pointer ? idsAt(opts.pointer.x, opts.pointer.y) : []);
			let down = opts.pointer?.down ?? false;
			for (let id of over) if (!hovered.has(id)) events.push({ type: 'pointerenter', id });
			for (let id of hovered) if (!over.has(id)) events.push({ type: 'pointerleave', id });
			if (wasDown && !down) {
				for (let id of pressed) if (over.has(id)) events.push({ type: 'pointerclick', id });
			}
			if (down && !wasDown) pressed = new Set(over);
			else if (!down) pressed.clear();
			hovered = over;
			wasDown = down;
			let snapshot = new Map([...ids].map(([id, n]) => [id, bounds(n)]));
			lastOps = ops;
			ranges = nextRanges;
			let frameRanges = ranges;
			let info = {
				get: (id: string) => {
					if (currentInfo !== info || !snapshot.has(id)) return undefined;
					let [start, end] = frameRanges.get(id)!;
					return { bounds: snapshot.get(id)!, replay: { directive: REPLAY, offset: start, length: end - start } };
				},
			};
			currentInfo = info;
			return {
				output,
				events,
				info,
				errors: [
					...(x.combiningExceeded()
						? [{ type: 'COMBINING_MARKS_EXCEEDED', message: 'a cell exceeds the combining-mark limit of 8; excess marks were dropped' }]
						: []),
					...(x.hrefInvalid() ? [{ type: 'INVALID_HREF', message: 'a link target has a character outside printable ASCII' }] : []),
				],
				animating: false,
			};
		},
		// deno-lint-ignore no-explicit-any
		update(events: readonly any[]) {
			for (let ev of events) {
				if (ev.type === 'capability' && ev.key === 'colordepth') truecolor = ev.value === 'truecolor';
				if (ev.type === 'capability' && ev.key === 'sync-output') syncOutput = !!ev.value;
				if (ev.type === 'resize') {
					for (let d of [ev.width, ev.height]) {
						if (!Number.isInteger(d) || d <= 0) throw new RangeError(`resize: invalid dimensions ${ev.width}x${ev.height}`);
					}
					if (ev.width === w && ev.height === h) continue;
					e.resize(ev.width, ev.height);
					hovered = new Set();
					wasDown = false;
					w = ev.width;
					h = ev.height;
					size(w, h);
					front = Array.from({ length: w * h }, () => BLANK);
				}
			}
			e.update(events);
		},
		get capabilities() {
			return Object.freeze({ ...caps, trueColor: truecolor, syncOutput, theme: {} });
		},
	};
}
