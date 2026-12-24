import { BASE, H, W, type Case } from './chrome-cases.ts';
import { createEngine } from './engine.ts';

export * from './chrome-cases.ts';

// The boxes the engine gives case c that differ from want.
export async function compare([, , css, html]: Case, want: Record<string, number[]>): Promise<string[]> {
	const e = await createEngine(W, H);
	const x = e.x;
	e.doc.addStyleSheet(BASE + css);
	e.parse(`<!doctype html><body>${html}`);
	e.frame(0);
	const ids = new Map<string, number>();
	const walk = (n: number) => {
		for (let c = x.nodeFirst(n); c > 0; c = x.nodeNext(c)) {
			for (let k = 0; k < x.nodeAttrCount(c); k++) {
				const at = x.nodeAttrValueAddr(c, k);
				const v = new TextDecoder().decode(new Uint8Array(x.memory.buffer).slice(at, at + x.nodeAttrValueLen(c, k)));
				if (v in want && !ids.has(v)) ids.set(v, c);
			}
			walk(c);
		}
	};
	walk(0);
	const diff: string[] = [];
	for (const [id, w] of Object.entries(want)) {
		const n = ids.get(id);
		const got = n === undefined ? [] : [x.boxX(n), x.boxY(n), x.boxW(n), x.boxH(n)].map((v: number) => Math.round(v * 100) / 100);
		if (got.length === 0 || got.some((v, k) => !(Math.abs(v - w[k]!) <= 0.1))) diff.push(`${id}: ours ${got} chrome ${w}`);
	}
	return diff;
}
