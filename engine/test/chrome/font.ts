// A font for Chrome that measures like a terminal whose cells are `ratio` as wide as tall: at a cell's height, ASCII
// advances one cell and wide characters two, with an ascent of one cell and no descent. Its glyphs are blank but for a
// full-height x, which sets the x-height that vertical-align: middle uses to one cell.
const GROUPS: [from: number, to: number, cells: number][] = [
	[0x20, 0x7e, 1], [0xa0, 0x2ff, 1], [0x300, 0x36f, 0], [0x2000, 0x206f, 1], [0x2190, 0x25ff, 1], [0x3000, 0x30ff, 2],
	[0x4e00, 0x9fff, 2], [0xac00, 0xacff, 2], [0xff01, 0xff60, 2], [0xff61, 0xff9f, 1], [0x1f300, 0x1f64f, 2],
];
const EM = 1024;

export function cellFont(ratio = 1): string {
	const adv = [EM, ...GROUPS.flatMap(([a, z, w]) => Array.from({ length: z - a + 1 }, () => w * EM * ratio))];
	const n = adv.length;
	const u16 = (...v: number[]) => Buffer.from(v.flatMap((x) => [(x >> 8) & 255, x & 255]));
	const u32 = (...v: number[]) => Buffer.concat(v.map((x) => { const b = Buffer.alloc(4); b.writeUInt32BE(x >>> 0); return b; }));
	let glyph = 1;
	const groups = GROUPS.map(([a, z]) => { const g = u32(a, z, glyph); glyph += z - a + 1; return g; });
	const x = Buffer.concat([u16(1, 0, 0, EM, EM, 3, 0), Buffer.alloc(4, 1), u16(0, EM, 0, -EM, 0, 0, EM, 0), Buffer.alloc(2)]);
	const name = Buffer.from('cells', 'utf16le').swap16();
	const tables: Record<string, Buffer> = {
		'OS/2': Buffer.concat([u16(4, EM, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from('CELL'), u16(0x40 | 0x80, 0x20, 0xffff, EM, 0, 0, EM, 0), u32(1, 0), u16(EM, EM, 0, 0x20, 1)]),
		cmap: Buffer.concat([u16(0, 1, 3, 10), u32(12), u16(12, 0), u32(16 + GROUPS.length * 12, 0, GROUPS.length), ...groups]),
		glyf: x,
		head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, EM), Buffer.alloc(16), u16(0, 0, EM, EM, 0, 6, 2, 1, 0)]),
		hhea: Buffer.concat([u32(0x10000), u16(EM, 0, 0, 2 * EM, 0, 0, 2 * EM, 1, 0, 0, 0, 0, 0, 0, 0, n)]),
		hmtx: u16(...adv.flatMap((a) => [a, 0])),
		loca: u32(...Array.from({ length: n + 1 }, (_, i) => (i > 0x78 - 0x1f ? x.length : 0))),
		maxp: Buffer.concat([u32(0x10000), u16(n, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
		name: Buffer.concat([u16(0, 4, 54), ...[1, 2, 4, 6].map((id) => u16(3, 1, 0x409, id, name.length, 0)), name]),
		post: Buffer.concat([u32(0x30000, 0, 0, 1, 0, 0, 0, 0)]),
	};
	const tags = Object.keys(tables).sort();
	const pow = 2 ** Math.floor(Math.log2(tags.length));
	let at = 12 + tags.length * 16;
	const pad = (b: Buffer) => Buffer.concat([b, Buffer.alloc(-b.length & 3)]);
	const sum = (b: Buffer) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
	const dir = tags.map((t) => { const e = Buffer.concat([Buffer.from(t), u32(sum(pad(tables[t]!)), at, tables[t]!.length)]); at += pad(tables[t]!).length; return e; });
	return Buffer.concat([u32(0x10000), u16(tags.length, pow * 16, Math.log2(pow), (tags.length - pow) * 16), ...dir, ...tags.map((t) => pad(tables[t]!))]).toString('base64');
}
