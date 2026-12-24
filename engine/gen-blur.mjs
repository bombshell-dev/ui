// Writes glyph-blur.zena: how each ASCII glyph comes apart as it blurs. Needs Chrome, at CHROME if it isn't in
// /Applications. Run with --print to see the table.
//
//   node engine/gen-blur.mjs [--print]
//
// Two glyphs look alike at a radius when they are close once both are blurred by it. So a glyph's stand-ins at a radius
// are the nearest ones there (for pieces, the nearest in how they differ from the average), and a glyph stops being legible at the radius where another letter gets close enough.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const FONT = 'Menlo, monospace';
/** Pieces of glyphs, as rectangles in fractions of a cell: a terminal draws these itself, whatever the font. */
const H = 1 / 2;
const T = 1 / 16;
const PIECES = {
	'▖': [[0, H, H, 1]],
	'▗': [[H, H, 1, 1]],
	'▘': [[0, 0, H, H]],
	'▝': [[H, 0, 1, H]],
	'▚': [[0, 0, H, H], [H, H, 1, 1]],
	'▞': [[H, 0, 1, H], [0, H, H, 1]],
	'▁': [[0, 7 / 8, 1, 1]],
	'▂': [[0, 6 / 8, 1, 1]],
	'▔': [[0, 0, 1, 1 / 8]],
	'▏': [[0, 0, 1 / 8, 1]],
	'▕': [[7 / 8, 0, 1, 1]],
	'─': [[0, H - T / 2, 1, H + T / 2]],
	'│': [[H - T, 0, H + T, 1]],
	'╴': [[0, H - T / 2, H, H + T / 2]],
	'╶': [[H, H - T / 2, 1, H + T / 2]],
	'╵': [[H - T, 0, H + T, H]],
	'╷': [[H - T, H, H + T, 1]],
	'╌': [[0.05, H - T / 2, 0.4, H + T / 2], [0.6, H - T / 2, 0.95, H + T / 2]],
	'═': [[0, H - 1.5 * T, 1, H - T / 2], [0, H + T / 2, 1, H + 1.5 * T]],
	'╡': [[0, H - 1.5 * T, H, H - T / 2], [0, H + T / 2, H, H + 1.5 * T], [H - T, 0, H + T, 1]],
	'╞': [[H, H - 1.5 * T, 1, H - T / 2], [H, H + T / 2, 1, H + 1.5 * T], [H - T, 0, H + T, 1]],
	'┌': [[H, H - T / 2, 1, H + T / 2], [H - T, H, H + T, 1]],
	'┐': [[0, H - T / 2, H, H + T / 2], [H - T, H, H + T, 1]],
	'└': [[H, H - T / 2, 1, H + T / 2], [H - T, 0, H + T, H]],
	'┘': [[0, H - T / 2, H, H + T / 2], [H - T, 0, H + T, H]],
	'┬': [[0, H - T / 2, 1, H + T / 2], [H - T, H, H + T, 1]],
	'┴': [[0, H - T / 2, 1, H + T / 2], [H - T, 0, H + T, H]],
};
/** The radii, in cells, that stand-ins are chosen for: letters at the first, pieces at the others. */
const RADII = [0.12, 0.3, 0.7];
const PER_RADIUS = 4;
/** How far apart two blurred glyphs are, for the ink they have, when they stop being told apart. */
const ALIKE = 0.3;

function inPage({ FONT, PIECES, RADII, PER_RADIUS, ALIKE }) {
	const [w, h, pad] = [16, 32, 16];
	const [W, HH] = [w + 2 * pad, h + 2 * pad];
	const canvas = Object.assign(document.createElement('canvas'), { width: W, height: HH });
	const g = canvas.getContext('2d', { willReadFrequently: true });
	g.font = `100px ${FONT}`;
	const size = (w * 100) / g.measureText('0').width;
	const ink = (draw) => {
		g.fillStyle = '#000';
		g.fillRect(0, 0, W, HH);
		g.fillStyle = '#fff';
		draw();
		const { data } = g.getImageData(0, 0, W, HH);
		return Float64Array.from({ length: W * HH }, (_, i) => data[i * 4] / 255);
	};
	const blur = (src, radius) => {
		const n = Math.ceil(radius * 3);
		const k = Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-((i - n) ** 2) / (2 * radius * radius)));
		const sum = k.reduce((a, b) => a + b);
		const pass = (from, dx, dy) => {
			const to = new Float64Array(W * HH);
			for (let y = 0; y < HH; y++)
				for (let x = 0; x < W; x++) {
					let v = 0;
					for (let i = -n; i <= n; i++) {
						const [X, Y] = [x + i * dx, y + i * dy];
						if (X >= 0 && X < W && Y >= 0 && Y < HH) v += from[Y * W + X] * k[i + n];
					}
					to[y * W + x] = v / sum;
				}
			return to;
		};
		return pass(pass(src, 1, 0), 0, 1);
	};
	const norm = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0));
	const apart = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

	// Most letters are a blob in the middle of the cell, and so are most pieces. What tells them apart is how each
	// differs from the average one, so that's what a piece has to share with its letter.
	const mean = (all) => all[0].map((_, i) => all.reduce((s, a) => s + a[i], 0) / all.length);
	const unlike = (soft, as, bs) => {
		const [ma, mb] = [as, bs].map((cs) => mean(cs.map((c) => soft.get(c))));
		return (a, b) => {
			const [x, y] = [soft.get(a).map((v, i) => v - ma[i]), soft.get(b).map((v, i) => v - mb[i])];
			return -x.reduce((s, v, i) => s + v * y[i], 0) / (norm(x) * norm(y));
		};
	};

	const letters = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
	const shapes = new Map();
	for (const c of letters)
		shapes.set(c, ink(() => {
			g.font = `${size}px ${FONT}`;
			g.fillText(c, pad, pad + h * 0.77);
		}));
	for (const [c, rects] of Object.entries(PIECES))
		shapes.set(c, ink(() => {
			for (const [a, b, x, y] of rects) g.fillRect(pad + a * w, pad + b * h, (x - a) * w, (y - b) * h);
		}));
	const at = (radius) => new Map([...shapes].map(([c, s]) => [c, blur(s, radius * w)]));

	const standIns = RADII.map((radius, k) => {
		const soft = at(radius);
		// The table is a string, so what one would escape stays out.
		const among = k === 0 ? letters.filter((c) => !`'"\\\`$`.includes(c)) : Object.keys(PIECES);
		const far = k === 0 ? (c, o) => apart(soft.get(c), soft.get(o)) : unlike(soft, letters, among);
		return letters.map((c) => among.filter((o) => o !== c).map((o) => [far(c, o), o]).sort((a, b) => a[0] - b[0]).slice(0, PER_RADIUS).map(([, o]) => o));
	});
	const steps = Array.from({ length: 14 }, (_, i) => 0.04 + i * 0.04);
	const legible = letters.map(() => 1);
	for (const radius of steps) {
		const soft = at(radius);
		letters.forEach((c, i) => {
			if (legible[i] !== 1) return;
			const near = Math.min(...letters.filter((o) => o !== c).map((o) => apart(soft.get(c), soft.get(o))));
			if (near / norm(soft.get(c)) < ALIKE) legible[i] = radius;
		});
	}
	return letters.map((c, i) => ({ c, legible: legible[i], standIns: standIns.map((s) => s[i]) }));
}

const dir = mkdtempSync(`${tmpdir()}/gen-blur-`);
let table;
try {
	writeFileSync(`${dir}/page.html`, `<!doctype html><meta charset=utf-8><body><script>
const out = (${inPage})(${JSON.stringify({ FONT, PIECES, RADII, PER_RADIUS, ALIKE })});
document.body.append(Object.assign(document.createElement('pre'), { textContent: '@@' + encodeURIComponent(JSON.stringify(out)) + '@@' }));
</script>`);
	const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
	const dom = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${dir}/profile`, '--virtual-time-budget=60000', '--dump-dom', `file://${dir}/page.html`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 });
	table = JSON.parse(decodeURIComponent(/@@(%5B.*?)@@/s.exec(dom)[1]));
} finally {
	rmSync(dir, { recursive: true, force: true });
}

// The radii spread over the letters by rank, so that a word comes apart over the whole range.
const order = table.toSorted((a, b) => a.legible - b.legible);
const rank = (row) => order.findIndex((r) => r.legible === row.legible) + (order.filter((r) => r.legible === row.legible).length - 1) / 2;
for (const row of table) row.level = Math.round((rank(row) / (order.length - 1)) * 15);

if (process.argv.includes('--print')) for (const r of table) console.log(r.c, String(r.level).padStart(2), r.legible.toFixed(2), r.standIns.map((s) => s.join('')).join('  '));

const pieces = Object.keys(PIECES);
const rows = table.map((r) => String.fromCharCode(65 + r.level) + r.standIns[0].join('') + r.standIns.slice(1).flat().map((c) => String.fromCharCode(65 + pieces.indexOf(c))).join(''));
const hex = pieces.map((c) => `0x${c.codePointAt(0).toString(16)}`);
const lines = [];
for (let i = 0; i < hex.length; i += 12) lines.push(`  ${hex.slice(i, i + 12).join(', ')},`);
writeFileSync(new URL('./glyph-blur.zena', import.meta.url), `// GENERATED by gen-blur.mjs. Do not edit.
//
// How each ASCII glyph from ! to ~ comes apart as it blurs, ${1 + RADII.length * PER_RADIUS} characters each: how long it stays legible, 'A' to 'P';
// the ${PER_RADIUS} letters nearest to it when a little blurred; and the ${PER_RADIUS} pieces nearest to it at each of two larger radii, 'A' + the
// index in BLUR_PIECES.
let TABLE: String = '${rows.join('')}';

export let BLUR_PIECES: FixedArray<i32> = [
${lines.join('\n')}
];

// How long glyph c stays legible, from 0 to 15.
export function blurLegible(c: i32): i32 {
  return TABLE.getByteAt((c - 33) * ${1 + RADII.length * PER_RADIUS}) - 65;
}

// Stand-in k (0 to ${PER_RADIUS - 1}) of glyph c at blur level 0, 1 or 2.
export function blurStandIn(c: i32, level: i32, k: i32): i32 {
  let b = TABLE.getByteAt((c - 33) * ${1 + RADII.length * PER_RADIUS} + 1 + level * ${PER_RADIUS} + k);
  if (level == 0) return b;
  return BLUR_PIECES[b - 65];
}
`);
