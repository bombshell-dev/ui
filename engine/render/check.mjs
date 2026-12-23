// Compares the compiled check.wasm (width, m256, m16) against tty's C reference, built by the scratch helper.
// Usage: node check.mjs widths.bin maps.bin   (the C helper's output)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const [widthsPath, mapsPath] = process.argv.slice(2);

const bytes = readFileSync(`${dir}../build/check.wasm`);
const { exports: x } = new WebAssembly.Instance(new WebAssembly.Module(bytes), {});

const widths = readFileSync(widthsPath);
let mismatches = 0;
let checked = 0;
const report = (what, input, got, want) => {
  mismatches++;
  if (mismatches <= 40) console.log(`MISMATCH ${what}(${input}): got ${got}, want ${want}`);
};

for (let cp = 0; cp <= 0x10ffff; cp++) {
  const want = (widths[cp] << 24) >> 24;
  const got = x.width(cp);
  checked++;
  if (got !== want) report('width', `U+${cp.toString(16)}`, got, want);
}
const widthMismatches = mismatches;

const maps = readFileSync(mapsPath);
const n = maps[0] | (maps[1] << 8);
const set = maps.subarray(2, 2 + n);
let off = 2 + n;
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
  const rgb = (set[i] << 16) | (set[j] << 8) | set[k];
  const w256 = maps[off++], w16 = maps[off++];
  const g256 = x.m256(rgb), g16 = x.m16(rgb);
  checked += 2;
  if (g256 !== w256) report('m256', `#${rgb.toString(16).padStart(6, '0')}`, g256, w256);
  if (g16 !== w16) report('m16', `#${rgb.toString(16).padStart(6, '0')}`, g16, w16);
}

console.log(`code points: 0..0x10FFFF (${0x110000}); rgb grid: ${n}^3 = ${n ** 3} colors x 2 maps; wasm ${bytes.length} bytes`);
console.log(`checked ${checked} values, mismatches: ${mismatches} (width ${widthMismatches})`);
console.log(mismatches === 0 ? 'PASS' : 'FAIL');
process.exit(mismatches === 0 ? 0 : 1);
