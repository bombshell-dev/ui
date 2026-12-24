// A table whose span attributes, displays or text change paints what a new engine would.
import { createEngine, type Engine } from './engine.ts';

const css =
	'html{font-size:16px}#t{background-color:#00f}#a{background-color:#f00}#e{background-color:#0f0}' +
	'.flat #r{display:block}.join #t{border-collapse:collapse}.join td{border:1px solid}';
type State = { body: string; colspan: string; rowspan: string; text: string };
const html = (s: State) =>
	`<body class="${s.body}"><table id=t><tr id=r><td id=a colspan="${s.colspan}">${s.text}</td><td id=b>bb</td></tr>` +
	`<tr><td id=c>c</td><td id=d rowspan="${s.rowspan}">dd</td><td id=e>e</td></tr><tr><td>f</td></tr></table>`;
const attr = (localName: string, value: string) => ({ namespace: null, prefix: null, localName, name: localName, value });

async function open(s: State): Promise<Engine> {
	const e = await createEngine(40, 12, undefined, [8, 16]);
	e.doc.addStyleSheet(css);
	e.parse(html(s));
	e.frame(0);
	return e;
}

function shot(e: Engine): string {
	const rows: string[] = [];
	for (let y = 0; y < 12; y++) {
		let row = '';
		for (let x = 0; x < 40; x++) row += `${e.x.cellBg(x, y).toString(16)} `;
		rows.push(row);
	}
	return `${e.grid()}\n${rows.join('\n')}`;
}

let state: State = { body: '', colspan: '1', rowspan: '1', text: 'one' };
const e = await open(state);
const id = (name: string) => e.doc.querySelectorAll(0, name)[0]!;
let failed = 0;
const seen = new Set<string>();
for (const change of [
	{ colspan: '2' },
	{ rowspan: '2' },
	{ text: 'one two three' },
	{ colspan: '3' },
	{ body: 'join' },
	{ colspan: '1', text: 'x' },
	{ rowspan: '0' },
	{ body: 'flat' },
	{ body: '' },
	{ colspan: 'x', rowspan: '-1' },
] as Partial<State>[]) {
	state = { ...state, ...change };
	const { tree } = e.doc;
	if (change.body !== undefined) tree.setAttribute(id('body'), attr('class', change.body));
	if (change.colspan !== undefined) tree.setAttribute(id('#a'), attr('colspan', change.colspan));
	if (change.rowspan !== undefined) tree.setAttribute(id('#d'), attr('rowspan', change.rowspan));
	if (change.text !== undefined) tree.setData(e.x.nodeFirst(id('#a')), change.text);
	e.frame(0);
	const got = shot(e);
	const want = shot(await open(state));
	const name = JSON.stringify(change);
	seen.add(want);
	if (got !== want) failed++;
	console.log(got === want ? `ok   ${name}` : `FAIL ${name}\n${got}\n--- want\n${want}`);
}
// The changes must show.
if (seen.size < 7) {
	console.log(`FAIL only ${seen.size} different frames`);
	failed++;
}
// Each level of nesting must not lay out all below it twice: at 40 levels that would never end.
{
	const deep = await createEngine(80, 24, undefined, [8, 16]);
	deep.parse(`<body>${'<div style="display:flex"><table><tr><td>'.repeat(40)}x${'</table></div>'.repeat(40)}`);
	const start = performance.now();
	deep.frame(0);
	const fast = performance.now() - start < 1000;
	if (!fast) failed++;
	console.log(`${fast ? 'ok  ' : 'FAIL'} nested tables in flex rows`);
}
// Cells that share a line join their corners in it.
async function drawn(name: string, css: string, rows: string, want: string[]) {
	const e = await createEngine(24, want.length, undefined, [8, 16]);
	e.doc.addStyleSheet(`body{margin:0}table{border-collapse:collapse}td{border:1px solid;padding:0 1ch}${css}`);
	e.parse(`<body><table>${rows}</table>`);
	e.frame(0);
	const got = e.grid().split('\n').map((l) => l.trimEnd()).join('\n').trimEnd();
	const ok = got === want.join('\n');
	if (!ok) failed++;
	console.log(ok ? `ok   ${name}` : `FAIL ${name}\n${got}`);
	return e;
}
const SPANS = '<tr><td>a<td>b<tr><td rowspan=2>c<td>d<tr><td>e<tr><td colspan=2>f';
const JOINED = ['┌───┬───┐', '│ a │ b │', '├───┼───┤', '│   │ d │', '│ c ├───┤', '│   │ e │', '├───┴───┤', '│ f     │', '└───────┘'];
await drawn('joined lines', '', SPANS, JOINED);
await drawn('joined lines on a background', 'td{background-color:#00f}', SPANS, JOINED);
await drawn('a radius does not round them', 'td{border-radius:1ch}', SPANS, JOINED);
await drawn('lines between rows only', 'td{border-width:0 0 1px}', '<tr><td>a<td>b<tr><td>c<td>d', [' a  b', '──────', ' c  d', '──────']);
await drawn('a table in a cell keeps its own', 'td td{padding:0}', '<tr><td><table><tr><td>a<td>b</table>', ['┌───────┐', '│ ┌─┬─┐ │', '│ │a│b│ │', '│ └─┴─┘ │', '└───────┘']);
{
	const e = await drawn('one cell with borders', 'td{border:0}.on{border:1px solid}', '<tr><td class=on>a<td>b', ['┌───┐', '│ a │ b', '└───┘']);
	const cell = e.doc.querySelectorAll(0, 'td')[1]!;
	const grid = () => e.grid().split('\n').map((l) => l.trimEnd()).join('\n').trimEnd();
	e.doc.tree.setAttribute(cell, attr('class', 'on'));
	e.frame(16);
	const joined = grid() === '┌───┬───┐\n│ a │ b │\n└───┴───┘';
	e.doc.tree.setAttribute(cell, attr('class', ''));
	e.frame(32);
	const parted = grid() === '┌───┐\n│ a │ b\n└───┘';
	if (!joined || !parted) failed++;
	console.log(`${joined && parted ? 'ok  ' : 'FAIL'} a join comes and goes with its line`);
}
if (failed) process.exitCode = 1;
