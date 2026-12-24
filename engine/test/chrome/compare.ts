import { readdirSync } from 'node:fs';
import { createEngine, type Engine } from '../engine.ts';
import { base, H, W, type Case, type Cell, type Group } from './case.ts';

/** The case groups named, or all of them. */
export async function groups(names: string[]): Promise<[string, Group][]> {
	const all = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.cases.ts')).map((f) => f.slice(0, -9));
	const missing = names.filter((n) => !all.includes(n));
	if (missing.length) throw new Error(`no such case group: ${missing.join(', ')} (there are ${all.join(', ')})`);
	return Promise.all((names.length ? names : all).map(async (n): Promise<[string, Group]> => [n, await import(`./${n}.cases.ts`)]));
}

async function open(css: string, html: string, cell: Cell = [1, 1]): Promise<Engine> {
	const e = await createEngine(W, H, undefined, cell);
	e.doc.addStyleSheet(base(cell) + css);
	e.parse(`<!doctype html><body>${html}`);
	e.frame(0);
	return e;
}

function elements({ x }: Engine): number[] {
	const out: number[] = [];
	const walk = (n: number) => {
		for (let c = x.nodeFirst(n); c > 0; c = x.nodeNext(c)) {
			if (x.nodeKind(c) === 2) out.push(c);
			walk(c);
		}
	};
	walk(0);
	return out;
}

const box = ({ x }: Engine, n: number): number[] => [x.boxX(n), x.boxY(n), x.boxW(n), x.boxH(n)].map((v: number) => Math.round(v * 100) / 100);

// The boxes the engine gives case c that differ from want.
export async function compare([, , css, html]: Case, want: Record<string, number[]>, cell?: Cell): Promise<string[]> {
	const e = await open(css, html, cell);
	const ids = new Map<string, number>();
	for (const n of elements(e)) {
		for (let k = 0; k < e.x.nodeAttrCount(n); k++) {
			const at = e.x.nodeAttrValueAddr(n, k);
			const v = new TextDecoder().decode(new Uint8Array(e.x.memory.buffer).slice(at, at + e.x.nodeAttrValueLen(n, k)));
			if (v in want && !ids.has(v)) ids.set(v, n);
		}
	}
	const diff: string[] = [];
	for (const [id, w] of Object.entries(want)) {
		const n = ids.get(id);
		const got = n === undefined ? [] : box(e, n);
		if (got.length === 0 || got.some((v, k) => !(Math.abs(v - w[k]!) <= 0.1))) diff.push(`${id}: ours ${got} chrome ${w}`);
	}
	return diff;
}

// Swaps style attributes of case c at random, four times, and compares each frame with a fresh engine's.
export async function incremental([, , css, html]: Case, seed: number, cell?: Cell): Promise<string[]> {
	const styles = [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]!);
	if (styles.length < 2) return [];
	let s = seed;
	const rnd = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const e = await open(css, html, cell);
	const styled = elements(e).filter((n) => Array.from({ length: e.x.nodeAttrCount(n) }, (_, k) => k).some((k) => {
		const at = e.x.nodeAttrValueAddr(n, k);
		return styles.includes(new TextDecoder().decode(new Uint8Array(e.x.memory.buffer).slice(at, at + e.x.nodeAttrValueLen(n, k))));
	}));
	const now = [...styles];
	for (let step = 1; step <= 4; step++) {
		const i = rnd(now.length);
		now[i] = styles[rnd(styles.length)]!;
		e.doc.tree.setAttribute(styled[i], { name: 'style', namespace: null, prefix: null, localName: 'style', value: now[i] });
		e.frame(step * 16);
		let k = 0;
		const f = await open(css, html.replace(/style="[^"]*"/g, () => `style="${now[k++]}"`), cell);
		const [a, b] = [e, f].map((g) => elements(g).map((n) => box(g, n).join()));
		const diff = a!.flatMap((v, n) => (v === b![n] ? [] : [`element ${n}: updated ${v} fresh ${b![n]}`]));
		if (diff.length || e.grid() !== f.grid()) return [`step ${step} (element ${i} became ${now[i]})`, ...(diff.length ? diff : ['same boxes, different cells'])];
	}
	return [];
}
