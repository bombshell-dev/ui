// Writes the table in engine/clusters.zena: the code points that belong to the character before them and take cells of
// their own, and those that belong to the one after. Unicode's rules for them come from ICU, so run it on a Node whose
// Unicode version is width.zena's:
//   node engine/gen-clusters.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const UNICODE = '17.0';
if (process.versions.unicode !== UNICODE) throw new Error(`needs Unicode ${UNICODE}, not ${process.versions.unicode}`);

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const isOne = (text) => [...segmenter.segment(text)].length === 1;

/** The runs of code points that test holds for, as [first, last]. */
function runs(test) {
	const list = [];
	for (let c = 0x80; c < 0x20000; c++) {
		if ((c >= 0xd800 && c < 0xe000) || !test(String.fromCodePoint(c))) continue;
		const last = list.at(-1);
		if (last?.[1] === c - 1) last[1] = c;
		else list.push([c, c]);
	}
	return list;
}

// Marks without cells need no entry, unless they join two runs that have some.
const after = runs((c) => isOne(`a${c}`)).filter(([a, z]) => {
	for (let c = a; c <= z; c++) if (!/[\p{Mn}\p{Me}\u200c\u200d]/u.test(String.fromCodePoint(c))) return true;
	return false;
});
const before = runs((c) => isOne(`${c}a`));

// Six hex digits each: the first code point, how many follow it, and whether they belong to what comes next.
const entries = [...after.map((r) => [...r, 0]), ...before.map((r) => [...r, 1])].sort((a, b) => a[0] - b[0]);
const table = entries.map(([a, z, next]) => {
	if (z - a > 63) throw new Error(`U+${a.toString(16)} starts too long a run`);
	return ((a << 7) | ((z - a) << 1) | next).toString(16).padStart(6, '0');
}).join('');

const file = new URL('./clusters.zena', import.meta.url);
const [head, tail] = readFileSync(file, 'utf8').split(/(?<=\/\/ <table>.*\n)[^]*(?=\/\/ <\/table>)/);
writeFileSync(file, `${head}let RUNS: String = '${table}';\nlet COUNT: i32 = ${entries.length};\n${tail}`);
console.log(`${entries.length} runs`);
