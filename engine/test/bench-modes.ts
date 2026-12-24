// Times 200 rows of four cells laid out as flex rows, a grid and a table: the first layout, a text change, a text
// change of another width, and a new terminal width. Medians in ms.
import { createEngine } from './engine.ts';

const base = 'html,body{display:block;margin:0}.c{white-space:nowrap}';
const modes: Record<string, string> = {
	flex: '.r{display:flex}.c{padding:0 1px}.a{width:8px}.b{flex:1}.e{width:10px}.d{width:6px}',
	grid: '.t{display:grid;grid-template-columns:8px 1fr 10px 6px}.r{display:contents}.c{padding:0 1px}',
	'grid, auto columns': '.t{display:grid;grid-template-columns:auto 1fr auto auto}.r{display:contents}.c{padding:0 1px}',
	'table, fixed': '.t{display:table;table-layout:fixed;width:100%}.r{display:table-row}.c{display:table-cell;padding:0 1px}',
	'table, auto': '.t{display:table;width:100%}.r{display:table-row}.c{display:table-cell;padding:0 1px}',
};
const median = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1]!;

async function make(css: string) {
	const e = await createEngine(120, 40);
	e.doc.addStyleSheet(base + css);
	const { tree } = e.doc;
	const el = (parent: number, value: string) => {
		const n = tree.createElement('div', 'http://www.w3.org/1999/xhtml', [{ name: 'class', namespace: null, prefix: null, localName: 'class', value }]);
		tree.insert(parent, n, null);
		return n;
	};
	const table = el(0, 't');
	const last: number[] = [];
	for (let i = 0; i < 200; i++) {
		const row = el(table, 'r');
		for (const [name, text] of [['a', 1000 + i], ['b', `worker-${i}`], ['e', 'running'], ['d', i % 100]]) {
			const t = tree.createText(String(text));
			tree.insert(el(row, `c ${name}`), t, null);
			if (name === 'd') last.push(t);
		}
	}
	return { e, tree, last };
}
type Page = Awaited<ReturnType<typeof make>>;

let now = 0;
function time({ e }: Page, styled = false): number {
	if (styled && e.x.advance(1) < 0) throw new Error('style');
	const t = performance.now();
	if (e.x.advance(3) < 0) throw new Error('layout');
	const ms = performance.now() - t;
	e.frame((now += 16));
	return ms;
}

console.log(`${''.padEnd(20)}${['first', 'edit', 'wide', 'resize'].map((h) => h.padStart(9)).join('')}`);
for (const [name, css] of Object.entries(modes)) {
	const first: number[] = [];
	for (let i = 0; i < 12; i++) first.push(time(await make(css), true));
	const page = await make(css);
	time(page, true);
	const edits = (a: string, b: string) => Array.from({ length: 300 }, (_, i) => {
		page.tree.setData(page.last[i % 10]!, i % 20 < 10 ? a : b);
		return time(page);
	});
	const edit = edits('11', '22');
	const wide = edits('123', '4');
	const resize = Array.from({ length: 150 }, (_, i) => {
		page.e.resize(120 - (i % 20), 40);
		return time(page, true);
	});
	console.log(name.padEnd(20) + [first, edit, wide, resize].map((a) => median(a).toFixed(3).padStart(9)).join(''));
}
