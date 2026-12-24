// Layouts Clay has no way to express, a page each. Clay stacks boxes in a row or a column, gives each piece of text one
// style, and floats boxes over text rather than beside it.
//
//   node ui/engine/gallery.ts                             in a terminal, from the spike root
//   node ui/engine/gallery.ts --page 2 --width 50         one page as text
//
// Keys: ←/→ or a page's number turn pages, ↑/↓ change the width, q quits.
import { parseArgs } from 'node:util';
import { createEngine } from './test/engine.ts';
import { createInput, detectTerminal } from '../packages/ui/node_modules/@bomb.sh/tty/esm/mod.js';

const { values: args } = parseArgs({ options: { page: { type: 'string' }, width: { type: 'string' } } });
const live = process.stdout.isTTY && !args.page;

const CSS = `
:root { --dim: rgb(128 132 148); --accent: rgb(110 168 255); --panel: rgb(128 132 148 / 18%) }
body { margin: 0; height: 100%; display: flex; flex-direction: column; padding: 1lh 3ch 0; box-sizing: border-box }
p, h1, h2, ul, dl, dd { margin: 0; padding: 0 }
h1 { font-size: 1em }
.why { color: var(--dim); margin-bottom: 1lh }
.stage { flex: 1; min-height: 0; overflow: clip; border-right: 1px solid var(--panel); padding-right: 1ch;
  box-sizing: content-box }
.stage > section { display: none }
.keys { color: var(--dim); display: flex; gap: 3ch; padding: 1lh 0 }
.keys b { color: CanvasText; font-weight: normal }
code { color: var(--accent); background-color: var(--panel); padding: 0 1ch }
a { color: var(--accent) }

#text p + p { margin-top: 1lh }
#text .typo { text-decoration: underline wavy rgb(240 100 100) }
#text kbd { background-color: var(--panel); padding: 0 1ch }
#text del { color: var(--dim) }

#float aside { float: right; width: 22ch; margin: 0 0 1lh 3ch; padding: 0 2ch; border: 1px solid var(--accent);
  border-radius: 1ch }
#float aside b { display: block; color: var(--accent) }
#float p + p { margin-top: 1lh }
#float .cap { float: left; color: var(--accent); font-weight: bold; margin-right: 1ch }

#table table { border-collapse: collapse; width: 100% }
#table th, #table td { border: 1px solid var(--dim); padding: 0 1ch; text-align: left; vertical-align: top }
#table th { color: var(--dim); font-weight: normal }
#table .n { text-align: right }
#table .ok { color: rgb(120 200 130) }
#table .bad { color: rgb(240 110 110) }

#grid .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(17ch, 1fr)); gap: 1lh 2ch }
#grid .card { background-color: var(--panel); padding: 0 1ch }
#grid .wide { grid-column: span 2 }
#grid .tall { grid-row: span 2 }
#grid .card span { display: block; color: var(--dim) }
#grid .card b { color: var(--accent) }

#wrap .tags { display: flex; flex-wrap: wrap; gap: 1lh 1ch }
#wrap .tags span { padding: 0 1ch; background-color: var(--panel) }
#wrap .tags .on { background-color: var(--accent); color: rgb(10 14 26); order: -1 }
#wrap p { color: var(--dim); margin-top: 1lh }

#cols .keysheet { columns: 24ch; column-gap: 4ch; column-rule: 1px solid var(--panel) }
#cols h2 { font-size: 1em; color: var(--accent) }
#cols dl { display: grid; grid-template-columns: max-content 1fr; column-gap: 2ch; margin-bottom: 1lh;
  break-inside: avoid }
#cols dt { color: var(--dim) }
#cols h2 { break-after: avoid }

#balance .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 1lh 4ch; text-align: center }
#balance .pair > * { border: 1px solid var(--panel); padding: 0 1ch }
#balance .label { border: none; color: var(--dim); padding: 0 }
#balance .good { text-wrap: balance }
`;

const dl = (title: string, keys: Record<string, string>) =>
	`<h2>${title}</h2><dl>${Object.entries(keys).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

const pages = [
	{
		id: 'text',
		title: 'Styled text that wraps as one paragraph',
		why: 'In Clay each style is its own box, so a sentence with a link in it breaks up when it wraps.',
		html: `<p>Run <code>pnpm add @clack/ui</code> and read <a href="https://bomb.sh/docs">the <b>getting started</b> guide</a>
before you <i>change anything</i>. The old <del>--legacy</del> flag is gone.</p>
<p>Press <kbd>ctrl</kbd> <kbd>c</kbd> to stop. Your config has one <span class=typo>mispelled</span> key, and
<b>two <span style="color: rgb(240 190 90)">deprecated</span> ones</b>, all in <a href="file:///etc/hosts">the same file</a>.</p>`,
	},
	{
		id: 'float',
		title: 'Text that flows around a box',
		why: 'A floating element in Clay covers the text under it. Nothing makes the lines beside it shorter.',
		html: `<aside><b>Heads up</b>Node 22 or later is needed for single binaries.</aside>
<p>Each line here is as long as the space beside the note allows. Once the text is past the bottom of the note, the lines
take the whole width again, without anyone working out where that happens.</p>
<p>Make the page narrower and the text finds its new shape by itself. This is what a help screen or a changelog wants when
one thing should stand out and the rest should still read as prose.</p>`,
	},
	{
		id: 'table',
		title: 'A table that sizes its own columns',
		why: 'Boxes in rows can line up their rows or their columns. Lining up both means measuring every cell first.',
		html: `<table><tr><th>package<th>check<th>result<th class=n>time
<tr><td rowspan=2>@clack/core<td>types<td class=ok>passed<td class=n>1.2s
<tr><td>unit<td class=ok>passed<td class=n>840ms
<tr><td rowspan=2>@clack/prompts<td>unit<td class=bad>2 failed: select keeps the old cursor after a filter<td class=n>12.4s
<tr><td>build<td class=ok>passed<td class=n>310ms
<tr><td colspan=3>3 of 4 checks passed<td class=n>14.8s</table>`,
	},
	{
		id: 'grid',
		title: 'A grid that picks its own column count',
		why: 'Clay has no grid: no spans in both directions, and no columns that appear when there is room.',
		html: `<div class=cards><div class="card wide"><b>1,284</b><span>requests a second, over the last five minutes</span></div>
<div class="card tall"><b>Regions</b><span>iad</span><span>fra</span><span>syd</span></div>
<div class=card><b>42ms</b><span>median</span></div><div class=card><b>310ms</b><span>p99</span></div>
<div class=card><b>0.02%</b><span>errors</span></div><div class="card wide"><b>v2.4.1</b><span>deployed 12 minutes ago</span></div></div>`,
	},
	{
		id: 'wrap',
		title: 'Items that wrap onto new lines',
		why: 'A Clay row never wraps. It squeezes its children or runs off the edge.',
		html: `<div class=tags>${
			['astro', 'solid', 'svelte', 'ember', 'qwik', 'angular', 'marko', 'alpine', 'htmx', 'preact', 'vue', 'lit']
				.map((t) => `<span${['preact', 'lit', 'vue'].includes(t) ? ' class=on' : ''}>${t}</span>`).join('')
		}</div><p>The highlighted ones come last in the source. <code>order: -1</code> moves them to the front.</p>`,
	},
	{
		id: 'cols',
		title: 'Content that fills columns by itself',
		why: 'In Clay you decide which item goes in which column, and again after each resize.',
		html: `<div class=keysheet>${dl('Move', { 'j k': 'down, up', 'g G': 'top, bottom', '/': 'search' })}${
			dl('Edit', { 'e': 'rename', 'd': 'delete', 'u': 'undo', 'y': 'copy the path' })
		}${dl('View', { 't': 'theme', 'b': 'sidebar' })}${dl('Git', { 's': 'stage', 'c': 'commit', 'p': 'push', 'l': 'log' })}${
			dl('App', { '?': 'this help', 'q': 'quit' })
		}</div>`,
	},
	{
		id: 'balance',
		title: 'Headlines without a lonely last word',
		why: 'Clay fills each line as far as it goes. It has no way to even them out.',
		html: `<div class=pair><div class=label>filled</div><div class=label>text-wrap: balance</div>${
			['Press any key to start the new project', 'Your changes were saved to the cloud', 'Someone else is editing this file']
				.map((t) => `<div>${t}</div><div class=good>${t}</div>`).join('')
		}</div>`,
	},
];

let W = (live && process.stdout.columns) || 100;
let H = (live && process.stdout.rows) || 32;
const e = await createEngine(W, H, undefined, [8, 16]);
e.doc.addStyleSheet(CSS);
e.doc.addStyleSheet(pages.map((p, i) => `body.p${i} #${p.id}, body.p${i} .t${i} { display: block }`).join('\n'));
e.doc.addStyleSheet('.head > div { display: none }');
e.doc.addStyleSheet(pages.map((_, i) => `body.p${i} .head > .t${i} { display: block }`).join('\n'));
e.parse(`<body class=p0><div class=head>${
	pages.map((p, i) => `<div class=t${i}><h1>${i + 1}  ${p.title}</h1><p class=why>${p.why}</p></div>`).join('')
}</div><div class=stage>${pages.map((p) => `<section id=${p.id}>${p.html}</section>`).join('')}</div>
<div class=keys><span><b>←/→</b> page</span><span><b>↑/↓</b> width</span><span><b>q</b> quit</span></div>`);

const body = e.doc.querySelectorAll(0, 'body')[0]!;
const stage = e.doc.querySelectorAll(0, '.stage')[0]!;
const set = (node: number, name: string, value: string) =>
	e.doc.tree.setAttribute(node, { name, namespace: null, prefix: null, localName: name, value });

let page = Math.min(Math.max(Number(args.page ?? 1), 1), pages.length) - 1;
let width = Number(args.width ?? 72);
const widest = () => W - 9;

function show() {
	width = Math.max(24, Math.min(width, widest()));
	set(body, 'class', `p${page}`);
	set(stage, 'style', `width: ${width}ch`);
}

if (!live) {
	show();
	e.frame(0);
	console.log(e.grid());
	process.exit(0);
}

const info = await detectTerminal();
e.capabilities(info.capabilities);
const input = await createInput({ terminfo: info });
e.title('zena engine gallery');
process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J');
process.stdout.write(info.probe);
process.on('exit', () => {
	e.title(null);
	process.stdout.write(e.frame(performance.now()));
	process.stdin.setRawMode(false);
	process.stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l');
});
const draw = () => process.stdout.write(e.frame(performance.now()));

const turns: Record<string, () => void> = {
	ArrowRight: () => page = (page + 1) % pages.length,
	ArrowLeft: () => page = (page + pages.length - 1) % pages.length,
	ArrowUp: () => width += 2,
	ArrowDown: () => width -= 2,
};
let wait: ReturnType<typeof setTimeout> | undefined;
function scan(bytes?: Uint8Array) {
	clearTimeout(wait);
	const { events, pending } = input.scan(bytes);
	e.update(events);
	for (const ev of events) {
		if (ev.type !== 'keydown' && ev.type !== 'keyrepeat') continue;
		if (ev.key === 'q' || ev.key === 'Escape' || (ev.key === 'c' && ev.ctrl)) process.exit(0);
		turns[ev.key]?.();
		if (pages[Number(ev.key) - 1]) page = Number(ev.key) - 1;
	}
	show();
	draw();
	if (pending) wait = setTimeout(() => scan(), pending.delay);
}
process.stdin.setRawMode(true);
process.stdin.on('data', (d: Buffer) => scan(new Uint8Array(d)));
process.stdout.on('resize', () => {
	W = process.stdout.columns || W;
	H = process.stdout.rows || H;
	process.stdout.write('\x1b[2J');
	e.resize(W, H);
	e.x.redraw();
	show();
	draw();
});
show();
draw();
