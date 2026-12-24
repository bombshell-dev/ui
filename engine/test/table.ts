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
if (failed) process.exitCode = 1;
