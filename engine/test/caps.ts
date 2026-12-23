// Capability consumption: compositing against the reported theme (renderer-spec §7.13), system colors (§8.5),
// subcell edges over the default background, synchronized output (§7.9), pointer shape gating (§7.10) and the window
// title (§7.12).
import { createEngine } from './engine.ts';

let failed = 0;
const DEFAULT = 1;
const REVERSE = 16;
const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
const text = (b: Uint8Array) => new TextDecoder().decode(b);

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
}

async function engine(css: string, html: string, w = 12, h = 3) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(`html { display: block } body { display: block; margin: 0 } p { display: block; margin: 0 } ${css}`);
	e.parse(html);
	return e;
}

{
	const e = await engine(`.lo { background-color: rgb(255 0 0 / 40%) } .hi { background-color: rgb(255 0 0 / 60%) }`, `<p class=lo>&nbsp;</p><p class=hi>&nbsp;</p>`);
	e.frame(0);
	eq('α < 128 over an unreported default background leaves the default', e.x.cellBg(0, 0), DEFAULT);
	eq('α ≥ 128 over an unreported default background takes the source, opaque', hex(e.x.cellBg(0, 1)), 'ffff0000');
	e.x.theme(1, 0x0000ff);
	const b = text(e.frame(16));
	eq('a reported background blends: 40% red over blue', hex(e.x.cellBg(0, 0)), 'ff660099');
	eq('a theme report repaints the blended cells', b.includes('48;2;102;0;153'), true);
}

{
	const e = await engine(
		`.box { background-color: rgb(0 128 0) } .c { background-color: Canvas } .ct { background-color: CanvasText }
		 .ansi { color: -ansi-red; background-color: -ansi-bright-blue }`,
		`<div class=box><p class=c>a</p><p class=ct>b</p><p class=ansi>c</p></div>`,
	);
	const b = text(e.frame(0));
	eq('Canvas as a background overwrites a painted cell with the default', e.x.cellBg(0, 0), DEFAULT);
	eq('CanvasText as a background falls back to the default until the theme reports', e.x.cellBg(0, 1), DEFAULT);
	eq('palette colors emit their SGR codes', b.includes(';31;104m'), true);
	e.x.theme(0, 0xeeeeee);
	e.frame(16);
	eq('CanvasText as a background takes the reported foreground', hex(e.x.cellBg(0, 1)), 'ffeeeeee');
}

{
	const e = await engine(`.under { color: rgb(255 255 255) } .scrim { position: absolute; inset: 0; background-color: rgb(0 0 0 / 50%) }`, `<p class=under>text</p><div class=scrim></div>`);
	e.x.theme(1, 0x202020);
	e.x.theme(0, 0xffffff);
	e.frame(0);
	eq('a translucent box keeps the glyph beneath it', String.fromCodePoint(e.x.cell(0, 0)), 't');
	eq('and tints its foreground', hex(e.x.cellFg(0, 0)), 'ff7f7f7f');
	eq('and its background', hex(e.x.cellBg(0, 0)), 'ff101010');
}

{
	const e = await engine(`.bar { position: absolute; left: 0; top: 0.5px; width: 3px; height: 1px; background-color: rgb(200 100 0) }`, `<div class=bar></div>`);
	e.frame(0);
	eq('a top edge over the default background: lower half block in the box color', [e.x.cell(0, 0), hex(e.x.cellFg(0, 0)), e.x.cellBg(0, 0)], [0x2584, 'ffc86400', DEFAULT]);
	eq('a bottom edge shows the default background as its glyph through reverse video', [e.x.cell(0, 1), hex(e.x.cellFg(0, 1)), e.x.cellBg(0, 1), (e.x.cellAttr(0, 1) & REVERSE) !== 0], [0x2584, 'ffc86400', DEFAULT, true]);
}

{
	const e = await engine(`.x { color: red }`, `<p class=x>hi</p>`);
	e.x.syncOutput(1);
	const first = text(e.frame(0));
	eq('sync output wraps the cell bytes', [first.startsWith('\x1b[?2026h'), first.endsWith('\x1b[?2026l')], [true, true]);
	eq('a frame with no cell bytes writes nothing', e.frame(16).length, 0);
}

{
	const e = await engine(`.p { cursor: pointer }`, `<p class=p>button</p>`);
	e.frame(0);
	e.x.pointer(1, 0);
	eq('no pointer shape while the capability is off', text(e.frame(16)).includes('\x1b]22'), false);
	e.x.pointerShapes(1);
	e.x.pointer(2, 0);
	eq('the shape under the pointer once it is on', text(e.frame(32)).includes('\x1b]22;pointer\x1b\\'), true);
}

{
	const e = await engine(``, `<p>x</p>`);
	e.frame(0);
	const setTitle = (s: string | null) => {
		if (s === null) return e.x.title(0, -1);
		const bytes = new TextEncoder().encode(s);
		const at = e.x.inbuf(bytes.length);
		new Uint8Array(e.x.memory.buffer, at, bytes.length).set(bytes);
		e.x.title(at, bytes.length);
	};
	setTitle('demo\x07\x1b]0;evil\u0085');
	eq('the first title pushes the stack and sets the cleaned title', text(e.frame(16)), '\x1b[22;2t\x1b]2;demo]0;evil\x1b\\');
	setTitle('demo]0;evil');
	eq('an unchanged title writes nothing', e.frame(32).length, 0);
	setTitle('next');
	eq('a new title sets it without another push', text(e.frame(48)), '\x1b]2;next\x1b\\');
	setTitle(null);
	eq('no title pops the stack', text(e.frame(64)), '\x1b[23;2t');
}

{
	// Hit testing follows boxes, not paint: opacity doesn't matter, pointer-events: none does.
	const css = `.ghost { position: absolute; top: 0; left: 0; width: 8px; height: 2px; opacity: 0 } .none { pointer-events: none }`;
	const plain = await engine(``, `<p>text</p>`);
	plain.frame(0);
	const text = plain.x.hit(0, 0);
	const ghost = await engine(css, `<p>text</p><div class=ghost>ghost</div>`);
	ghost.frame(0);
	eq('a box at opacity 0 paints nothing', String.fromCodePoint(ghost.x.cell(0, 0)), 't');
	eq('but takes hits over the text', [ghost.x.hit(0, 0) !== text, ghost.x.hit(0, 0) === ghost.x.hit(6, 1)], [true, true]);
	const through = await engine(css, `<p>text</p><div class="ghost none">ghost</div>`);
	through.frame(0);
	eq('with pointer-events: none, hits reach the text', through.x.hit(0, 0), text);
	eq('and an empty cell hits the root, not nothing', through.x.hit(6, 1) >= 0, true);
	const box = await engine(`.box { width: 5px; height: 1px }`, `<div class=box></div><p>x</p>`);
	box.frame(0);
	eq('a box with no background takes hits on its whole border box', box.x.hit(4, 0) === box.x.hit(0, 0) && box.x.hit(4, 0) !== box.x.hit(0, 1), true);
}

{
	// Computed records keep function colors; paint resolves them the way getComputedStyle does.
	const e = await engine(`:root { --a: rgb(90 160 255) } div { height: 1px }
		.mix { background-color: color-mix(in srgb, var(--a) 50%, rgb(0 0 0)) }
		.rel { background-color: rgb(from var(--a) b g r) }
		.ld { background-color: light-dark(rgb(255 0 0), rgb(0 0 255)) }
		.cur { color: rgb(200 100 0); background-color: color-mix(in srgb, currentcolor 50%, rgb(0 0 0)) }`,
		`<div class=mix></div><div class=rel></div><div class=ld></div>`, 12, 4);
	e.frame(0);
	eq('color-mix() resolves', hex(e.x.cellBg(0, 0)), 'ff2d5080');
	eq('a relative color, which css leaves out, is dropped', hex(e.x.cellBg(0, 1)), '00000001');
	eq('light-dark() resolves in the light scheme', hex(e.x.cellBg(0, 2)), 'ffff0000');
	const c = await engine(`div { height: 1px; color: rgb(200 100 0); background-color: color-mix(in srgb, currentcolor 50%, rgb(0 0 0)) }`, `<div></div>`);
	c.frame(0);
	eq('currentcolor inside color-mix() is the element color', hex(c.x.cellBg(0, 0)), 'ff643200');
}

{
	// border-color's initial value is currentcolor, which the computed record leaves out.
	const e = await engine(`.o { color: rgb(255 0 0) } .b { width: 4px; height: 3px; border: 1px solid }`, `<div class=o><div class=b></div></div>`, 8, 4);
	e.frame(0);
	eq('an unset border color is the inherited color', [String.fromCodePoint(e.x.cell(0, 0)), hex(e.x.cellFg(0, 0))], ['┌', 'ffff0000']);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
