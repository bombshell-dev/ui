// Records Chrome's boxes for the case groups (all, or those named). Run it after changing their cases:
//   CHROME=<chrome binary> node ui/engine/test/chrome/record.ts [group...]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { base, H, recorded, signature, W, type Case, type Cell } from './case.ts';
import { groups } from './compare.ts';
import { cellFont } from './font.ts';

export function record(list: Case[], cell: Cell = [1, 1]): Record<string, number[]>[] {
	const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
	const dir = mkdtempSync(`${tmpdir()}/chrome-layout-`);
	const page = `<!doctype html><meta charset=utf-8><body><iframe style="width:${W * cell[0]}px;height:${H * cell[1]}px;border:0"></iframe><script>
(async () => {
	const d = document.querySelector('iframe').contentDocument;
	d.open();
	d.write('<!doctype html><style></style><body>');
	d.close();
	const font = new d.defaultView.FontFace('cells', 'url(data:font/ttf;base64,${cellFont(cell[0] / cell[1])})');
	await font.load();
	d.fonts.add(font);
	const out = [];
	for (const [, , css, html] of ${JSON.stringify(list).replace(/<\//g, '<\\/')}) {
		d.querySelector('style').textContent = '${base(cell)}' + css;
		d.body.innerHTML = html;
		const r = {};
		for (const e of d.querySelectorAll('[id]')) {
			const b = e.getBoundingClientRect();
			r[e.id] = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100);
		}
		out.push(r);
	}
	document.body.innerHTML = '';
	document.body.append(Object.assign(document.createElement('pre'), { textContent: '@@' + JSON.stringify(out) + '@@' }));
})();
</script>`;
	try {
		writeFileSync(`${dir}/page.html`, page);
		const dom = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${dir}/profile`, '--virtual-time-budget=20000', '--dump-dom', `file://${dir}/page.html`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 });
		return JSON.parse(/@@(.*?)@@/s.exec(dom)![1]!);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

if (process.argv[1] === import.meta.filename) {
	for (const [name, group] of await groups(process.argv.slice(2))) {
		const list = recorded(group);
		const boxes = record(list, group.cell);
		writeFileSync(new URL(`./${name}.json`, import.meta.url), `[\n"${signature(list, group.cell)}",\n${boxes.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
		console.log(`${name}: ${boxes.length} cases recorded`);
	}
}
