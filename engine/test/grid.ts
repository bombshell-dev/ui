// A grid laid out again, with another item in its first row or other tracks, paints what a new engine would.
import { createEngine, type Engine } from './engine.ts';

const css =
	'html{font-size:16px}#p{display:grid;grid-template-columns:4ch 4ch;background-color:#f00;width:20ch}' +
	'#p.x{grid-template-columns:6ch 6ch}.f #b{order:-1}';
const html = (grid: string, body: string) =>
	`<body class="${body}"><p>one</p><p>two</p><p>three</p><div id=p class="${grid}"><div>a</div><div id=b>b</div><div>c</div></div>`;
const attr = (localName: string, value: string) => ({ namespace: null, prefix: null, localName, name: localName, value });

async function open(page: string): Promise<Engine> {
	const e = await createEngine(40, 10, undefined, [8, 16]);
	e.doc.addStyleSheet(css);
	e.parse(page);
	e.frame(0);
	return e;
}

function shot(e: Engine): string {
	const rows: string[] = [];
	for (let y = 0; y < 10; y++) {
		let row = '';
		for (let x = 0; x < 40; x++) row += e.x.cellBg(x, y) === e.x.cellBg(39, 9) ? '.' : '#';
		rows.push(row);
	}
	return `${e.grid()}\n${rows.join('\n')}`;
}

const e = await open(html('', ''));
const body = e.x.nodeNext(e.x.nodeFirst(e.x.nodeFirst(0)));
let grid = e.x.nodeFirst(body);
while (e.x.nodeNext(grid) > 0) grid = e.x.nodeNext(grid);
let failed = 0;
for (const [g, b] of [['x', ''], ['x', 'f'], ['', 'f'], ['', ''], ['x', 'f']] as const) {
	e.doc.tree.setAttribute(body, attr('class', b));
	e.doc.tree.setAttribute(grid, attr('class', g));
	e.frame(0);
	const got = shot(e);
	const want = shot(await open(html(g, b)));
	if (got !== want) failed++;
	console.log(got === want ? `ok   grid "${g}" in "${b}"` : `FAIL grid "${g}" in "${b}"\n${got}\n--- want\n${want}`);
}
if (failed) process.exitCode = 1;
