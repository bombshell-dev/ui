// Records Chrome's boxes for chrome-cases.ts into chrome.json. Run it after changing the cases:
//   CHROME=<chrome binary> node ui/engine/test/chrome-record.ts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { BASE, cases, generated, H, W, type Case } from './chrome-cases.ts';

export function record(list: Case[]): Record<string, number[]>[] {
	const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
	const dir = mkdtempSync(`${tmpdir()}/chrome-layout-`);
	const page = `<!doctype html><body><script>
const out = [];
for (const [, , css, html] of ${JSON.stringify(list).replace(/<\//g, '<\\/')}) {
	const f = document.createElement('iframe');
	f.style.cssText = 'width:${W}px;height:${H}px;border:0';
	document.body.append(f);
	const d = f.contentDocument;
	d.open();
	d.write('<!doctype html><style>${BASE}' + css + '</style><body>' + html);
	d.close();
	const r = {};
	for (const e of d.querySelectorAll('[id]')) {
		const b = e.getBoundingClientRect();
		r[e.id] = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100);
	}
	out.push(r);
	f.remove();
}
document.body.innerHTML = '';
document.body.append(Object.assign(document.createElement('pre'), { textContent: '@@' + JSON.stringify(out) + '@@' }));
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
	const list = [...cases, ...generated(300)];
	const boxes = record(list);
	writeFileSync(new URL('./chrome.json', import.meta.url), `[\n${boxes.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
	console.log(`${boxes.length} cases recorded`);
}
