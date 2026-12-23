// A copy of @bomb.sh/css's JS host (src/) running the merged engine, with the instance it makes exposed so a test can
// call the merged module's own exports.
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

export function hostDir(wasm: string): string {
	const dir = mkdtempSync(`${tmpdir()}/merged-host-`);
	cpSync(new URL('../../../css/src/', import.meta.url), `${dir}/src`, { recursive: true });
	writeFileSync(
		`${dir}/src/wasm.ts`,
		`import { readFileSync } from 'node:fs';\nconst bytes = readFileSync(${JSON.stringify(wasm)});\nexport function wasmBytes(): Uint8Array<ArrayBuffer> {\n\treturn new Uint8Array(bytes);\n}\n`,
	);
	const engine = `${dir}/src/engine.ts`;
	const src = readFileSync(engine, 'utf8').replace(
		'return new WebAssembly.Instance(compiled, {}).exports as unknown as Exports;',
		'const x = new WebAssembly.Instance(compiled, {}).exports as unknown as Exports;\n\t(globalThis as any).__mergedEngine = x;\n\treturn x;',
	);
	writeFileSync(engine, src);
	return `${dir}/src`;
}
