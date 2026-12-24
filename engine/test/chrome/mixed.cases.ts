// Random layouts of floats, columns and tables, with text styles added to them at random.
import type { Case } from './case.ts';
import * as columns from './columns.cases.ts';
import * as floats from './floats.cases.ts';
import * as table from './table.cases.ts';

export const gaps = new Set<string>();
export const cases: Case[] = [];

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 104729;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const block = () => pick('', '', 'line-height:2;', 'line-height:1.5;', 'line-height:3;', 'overflow-wrap:anywhere;', 'word-break:break-all;', 'letter-spacing:1px;', 'text-indent:3px;');
	const inline = () => pick('', '', 'padding:0 1px;', 'margin:0 1px;', 'vertical-align:1px;', 'line-height:3;', 'letter-spacing:1px;', 'word-break:break-all;', 'border-left:1px solid;');
	const groups = [floats, columns, table];
	const each = Math.ceil(count / groups.length);
	return groups.flatMap((g) => g.generated(each, seed)).slice(0, count).map(([group, , css, html], k): Case => {
		const body = html
			.replace(/id=root style="/, () => `id=root style="${block()}`)
			.replace(/<span (id=n\d+)>/g, (_, id) => `<span ${id} style="${inline()}">`);
		return [group, `#${seed}.${k}`, css, body];
	});
}
