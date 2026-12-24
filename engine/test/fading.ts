// Text that fades is drawn in 16 levels a channel, so that a terminal caches fewer glyphs. At rest every color is
// exact, and backgrounds always are. Run with --print to see every case.
import { createEngine } from './engine.ts';

const print = process.argv.includes('--print');
let failed = 0;
const BASE = `html { display: block } body { display: block; margin: 0; background: rgb(30 30 30) } div, p { display: block; margin: 0 } div { color: rgb(200 101 53) } `;

function check(name: string, ok: boolean, got: unknown = '') {
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok || print) console.log(JSON.stringify(got));
}

const W = 12;
async function engine(css: string, html = '<div>text</div>', h = 2) {
	const e = await createEngine(W, h, undefined, [8, 16]);
	e.doc.addStyleSheet(BASE + css);
	e.parse(html);
	return e;
}
const hex = (n: number) => (n & 0xffffff).toString(16).padStart(6, '0');
const fg = (e: any, x = 0, y = 0) => hex(e.x.cellFg(x, y));
const bg = (e: any, x = 0, y = 0) => hex(e.x.cellBg(x, y));
const stepped = (c: string) => [0, 2, 4].every((i) => Number.parseInt(c.slice(i, i + 2), 16) % 17 === 0);
const EXACT = 'c86535';

/** The foreground at (x, y) in every frame up to `ms`; also whether a full paint would have given the same cells. */
async function play(css: string, html: string | undefined, { ms = 240, at = [[0, 0]] } = {}) {
	const e = await engine(css, html);
	const full = await engine(css, html);
	const cells = (x: any) => Array.from({ length: W * 2 }, (_, i) => [x.x.cell(i % W, (i / W) | 0), x.x.cellFg(i % W, (i / W) | 0), x.x.cellBg(i % W, (i / W) | 0)]).join();
	const seen: string[][] = [];
	const bgs: string[] = [];
	let same = true;
	for (const x of [e, full]) x.frame(0);
	for (let t = 0; t <= ms; t += 8) {
		e.frame(t);
		full.x.forceRebuild();
		full.frame(t);
		same &&= cells(e) === cells(full);
		seen.push(at.map(([x, y]) => fg(e, x, y)));
		bgs.push(bg(e));
	}
	return { seen, bgs, same };
}
const from = (rule: string, transition: string) => `div { transition: ${transition} } @starting-style { div { ${rule} } }`;

{
	const { seen, same } = await play(from('opacity: 0', 'opacity 200ms linear'), undefined);
	const moving = seen.slice(1, -7).map(([c]) => c!).filter((c) => c !== '000000');
	check('text fading by opacity takes 16 levels a channel', moving.length > 15 && moving.every(stepped), seen);
	check('and ends on its exact color', seen.at(-1)![0] === EXACT, seen.at(-1));
	check('it repaints as a full paint would', same, seen);
}
{
	const e = await engine('div { opacity: 0.37 }');
	e.frame(0);
	e.frame(16);
	check('a still opacity is exact', !stepped(fg(e)), fg(e));
}
{
	const html = '<div>ab<span>cd</span><b>ef</b></div>';
	const { seen, same } = await play(`${from('color: rgb(10 20 30)', 'color 200ms linear')} b { color: rgb(1 2 3) }`, html, { at: [[0, 0], [2, 0], [4, 0]] });
	const mid = seen.slice(2, 20);
	check('text fading by color does too, inherited or not', mid.every(([a, b]) => stepped(a!) && a === b), seen);
	check('text inside with its own color keeps it', seen.every(([, , c]) => c === '010203'), seen);
	check('and the color ends exact', seen.at(-1)![0] === EXACT && seen.at(-1)![1] === EXACT && same, seen.at(-1));
}
{
	const { seen, bgs } = await play(`div { background: rgb(40 40 40) } ${from('background: rgb(230 230 230)', 'background-color 200ms linear')}`, undefined);
	check('a background fades smoothly, and text on it is exact', new Set(bgs).size > 20 && seen.every(([c]) => c === EXACT), [bgs, seen]);
}
{
	const { seen, same } = await play(from('opacity: 0', 'opacity 200ms step-start'), undefined);
	check('a fade that got to its end early is exact once it is over', seen.at(-1)![0] === EXACT && same, seen);
}
{
	const css = '@keyframes f { from { opacity: 0.2 } } section { display: block; animation: f 200ms linear } p { position: absolute; top: 0; left: 0; color: rgb(200 101 53) }';
	const { seen, same } = await play(css, '<section><p>text</p></section>');
	check('an animation around positioned text counts', stepped(seen[8]![0]!) && seen.at(-1)![0] === EXACT && same, seen);
}

console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
