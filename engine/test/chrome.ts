// Box layout against Chrome: every case in chrome-cases.ts, compared with the boxes recorded in chrome.json.
// --verbose prints the known gaps' differences too; --fuzz <seed> records and compares 300 new random trees.
import { readFileSync } from 'node:fs';
import { cases, compare, GAPS, generated, type Case } from './chrome-compare.ts';

const at = process.argv.indexOf('--fuzz');
let list: Case[] = [...cases, ...generated(300)];
let want: Record<string, number[]>[];
if (at > 0) {
	const { record } = await import('./chrome-record.ts');
	list = generated(300, Number(process.argv[at + 1]));
	want = record(list);
} else want = JSON.parse(readFileSync(new URL('./chrome.json', import.meta.url), 'utf8'));

if (want.length !== list.length) throw new Error('chrome.json is out of date: run chrome-record.ts');
let failed = 0;
let gaps = 0;
for (const [i, c] of list.entries()) {
	const diff = await compare(c, want[i]!);
	const gap = GAPS.has(c[1]);
	if (gap) gaps++;
	if (gap === diff.length > 0 && !(gap && process.argv.includes('--verbose'))) continue;
	if (gap !== diff.length > 0) failed++;
	console.log(`${gap ? (diff.length ? 'gap ' : 'FAIL no longer a gap:') : 'FAIL'} [${c[0]}] ${c[1]}\n     ${diff.join('\n     ')}${c[0] === 'generated' ? `\n     ${c[3]}` : ''}`);
}
console.log(failed ? `${failed} of ${list.length} failed` : `all ok (${list.length - gaps} match, ${gaps} known gaps)`);
if (failed) process.exitCode = 1;
