// Writes build/host: @bomb.sh/css's JS host (css/src) on the merged engine, plus engineOf(), which gives a
// StyleDocument's engine, and sharedProperties(), which names
// the properties. It stands in for @bomb.sh/css, so ui's copy of a document's tree is the one that's drawn.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const out = new URL('./build/host/', import.meta.url);
rmSync(out, { recursive: true, force: true });
cpSync(new URL('../../css/src/', import.meta.url), out, { recursive: true });
cpSync(new URL('./build/engine.wasm', import.meta.url), new URL('engine.wasm', out));
writeFileSync(
	new URL('wasm.ts', out),
	`import { readFileSync } from 'node:fs';
export function wasmBytes(): Uint8Array<ArrayBuffer> {
	return new Uint8Array(readFileSync(new URL('./engine.wasm', import.meta.url)));
}
`,
);
const edit = (name, from, to) => {
	const file = new URL(name, out);
	const text = readFileSync(file, 'utf8');
	if (!text.includes(from)) throw new Error(`${name} has no ${from}`);
	writeFileSync(file, text.replace(from, to));
};
edit('document.ts', '\t\tthis.#x = x;\n', '\t\tthis.#x = x;\n\t\tengines.set(this, x);\n');
edit(
	'document.ts',
	'class Sheet implements',
	`const engines = new WeakMap<object, Exports>();

export function engineOf(document: StyleDocument): Exports {
	return engines.get(document)!;
}

class Sheet implements`,
);
edit('index.ts', 'export {\n\tStyleDocument,', 'export {\n\tengineOf,\n\tStyleDocument,');
edit(
	'index.ts',
	'export { parseStyleAttribute,',
	'export { sharedProperties, parseStyleAttribute,',
);
