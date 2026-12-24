// Compares box layout with Chrome's, recorded by chrome/record.ts, for every chrome/*.cases.ts group or those named.
//   node ui/engine/test/chrome.ts [group...] [--verbose] [--fuzz <seed>] [--incremental <seed>]
// --verbose shows how known gaps differ. --fuzz compares 300 new random trees of each group, for which it needs Chrome.
// --incremental restyles 150 random trees instead, and compares each update with a fresh layout.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { recorded, signature } from './chrome/case.ts';
import { compare, groups, incremental } from './chrome/compare.ts';
import { record } from './chrome/record.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { verbose: { type: 'boolean' }, fuzz: { type: 'string' }, incremental: { type: 'string' } } });
let bad = 0;
for (const [name, group] of await groups(positionals)) {
	let failed = 0;
	let known = 0;
	const seed = Number(values.fuzz ?? values.incremental ?? 1);
	const list = values.fuzz ? group.generated?.(300, seed) ?? [] : values.incremental ? group.generated?.(150, seed) ?? [] : recorded(group);
	const want = values.incremental || !list.length ? [] : values.fuzz ? record(list, group.cell) : JSON.parse(readFileSync(new URL(`./chrome/${name}.json`, import.meta.url), 'utf8'));
	if (list.length && !values.incremental && !values.fuzz && want.shift() !== signature(list, group.cell)) {
		console.log(`FAIL ${name}: recorded from other cases. Run: node ui/engine/test/chrome/record.ts ${name}`);
		bad++;
		continue;
	}
	for (const [i, c] of list.entries()) {
		const diff = values.incremental ? await incremental(c, seed + i, group.cell) : await compare(c, want[i], group.cell);
		const gap = !values.fuzz && !values.incremental && group.gaps?.has(c[1]);
		if (gap && diff.length) known++;
		if (gap ? !diff.length : diff.length) {
			failed++;
			console.log(`FAIL ${gap ? 'no longer a gap: ' : ''}${name} [${c[0]}] ${c[1]}\n     ${diff.join('\n     ')}\n     ${c[2]}\n     ${c[3]}`);
		} else if (diff.length && values.verbose) console.log(`gap  ${name} [${c[0]}] ${c[1]}\n     ${diff.join('\n     ')}`);
	}
	console.log(failed ? `${name}: ${failed} of ${list.length} failed` : `${name}: ok (${list.length - known} match, ${known} known gaps)`);
	bad += failed;
}
process.exit(bad ? 1 : 0);
