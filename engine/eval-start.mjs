// Runs a Zena module's variable initializers at build time, with Binaryen's wasm-ctor-eval, and writes a module whose
// globals start with their results: V8 would otherwise compile a function of 800 assignments to run it once.
// Usage: node ui/engine/eval-start.mjs <bin dir> <in.wasm> <out.wasm> [wasm-opt feature flags]
//
// Zena's start function sets the string literals' bytes, runs every initializer, and ends with main.zena's init().
// wasm-ctor-eval can't keep a reference to those bytes, which come from a passive data segment. So what holds a
// String is emptied before the evaluation ends, and a new start function sets the bytes and those strings, then calls
// init(). The input needs its names (zena -g).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const [bin, input, output, ...features] = process.argv.slice(2);
const dir = mkdtempSync(`${tmpdir()}/eval-start-`);
const file = (name) => `${dir}/${name}.wat`;
const run = (tool, ...args) =>
	execFileSync(`${bin}/${tool}`, [...args, ...features], { maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

function found(value, what) {
	if (!value) throw new Error(`eval-start: ${what} not found: has Zena's output changed?`);
	return value;
}

/** The s-expression of wat that starts at index i. */
function expression(wat, i) {
	let depth = 0;
	let quoted = false;
	for (let k = i; k < wat.length; k++) {
		const c = wat[k];
		if (quoted) {
			if (c === '\\') k++;
			else if (c === '"') quoted = false;
		} else if (c === '"') quoted = true;
		else if (c === '(') depth++;
		else if (c === ')' && --depth === 0) return wat.slice(i, k + 1);
	}
	throw new Error('eval-start: unbalanced parentheses');
}
const starting = (wat, text) => {
	const i = wat.indexOf(text);
	found(i >= 0, text);
	return expression(wat, i);
};

try {
	run('wasm-opt', input, '-g', '-S', '-o', file('in'));
	let wat = readFileSync(file('in'), 'utf8');

	const [startDecl, startName] = found(/\(start (\$\S+)\)/.exec(wat), 'the start function');
	const start = starting(wat, `(func ${startName} `);
	const [bytes, segment] = found(
		/\(array\.new_data \$\S+ (\$\S+)\s+\(i32\.const 0\)\s+\(i32\.const \d+\)\s+\)/.exec(start),
		'the string literals',
	);
	const bytesGlobal = found(/\(global\.set (\$\S+)\s+\(array\.new_data/.exec(start), 'their global')[1];
	const init = found(/\(global\.set \$\S+\s+\(call \$init\)\s*\)/.exec(start), 'the call of init()')[0];
	if (/\S/.test(start.slice(start.indexOf(init) + init.length, -1)))
		throw new Error('eval-start: init() must be the last initializer to run');
	const data = starting(wat, `(data ${segment} `);
	const [, cache, cacheType, literals] = found(
		/\(global (\$\S+) (?:\(mut )?\(ref (?:null )?(\$\S+)\)\)? \(array\.new_default \2\s+\(i32\.const (\d+)\)/.exec(wat),
		'the string literal cache',
	);
	const strings = [...wat.matchAll(/\(global (\$\S+) \(mut \(ref null \$String\)\)/g)].map(([, name]) => ({
		name,
		set: starting(start, `(global.set ${name}\n`),
	}));

	// No other initializer reads a string's bytes, so zeros stand in for them.
	const size = Number(/\(i32\.const (\d+)\)\s+\)$/.exec(bytes)[1]);
	const type = /new_data (\$\S+)/.exec(bytes)[1];
	const zeros = `(array.new_default ${type} (i32.const ${size}))`;
	let evaluated = start.replace(init, '').replace(bytes, () => zeros);
	for (const { set } of strings) evaluated = evaluated.replace(set, '');
	wat = wat
		.replace(startDecl, '(export "$eval" (func $eval)) (export "$rest" (func $eval-start$rest))')
		.replace(data, '')
		.replace(
			start,
			() => `${evaluated}
			(func $eval (call $evalAll))
			(func $evalAll
				(call ${startName})
				(global.set ${bytesGlobal} (ref.null none))
				(array.fill ${cacheType} (global.get ${cache}) (i32.const 0) (ref.null none) (i32.const ${literals})))
			(func $eval-start$rest
				${strings.map(({ set }) => set).join('\n')}
				(drop (call $init)))`,
		);
	writeFileSync(file('eval'), wat);
	run('wasm-ctor-eval', file('eval'), '-g', '-S', '--ctors=$eval', '-o', file('evaluated'));

	wat = readFileSync(file('evaluated'), 'utf8');
	if (wat.includes('"$eval"')) throw new Error('eval-start: wasm-ctor-eval gave up on the initializers');
	// It writes every array out element by element.
	const constant = String.raw`\((?:i32\.const|f64\.const|ref\.null) [^()\s]+\)`;
	wat = wat.replace(
		new RegExp(String.raw`\(array\.new_fixed (\$\S+) (\d+)\s+(${constant})(?:\s+\3)*\s*\)`, 'g'),
		(_, arrayType, length, value) => `(array.new ${arrayType} ${value} (i32.const ${length}))`,
	);
	if (wat.includes(`(i32.const ${size}))`)) throw new Error('eval-start: a global still holds a string');
	wat = `${wat.replace(/\(export "\$rest" [^\n]*\)/, '').trimEnd().slice(0, -1)}
		${data.replace(segment, '$eval-start$strings')}
		(func $eval-start
			(global.set ${bytesGlobal} ${bytes.replace(segment, '$eval-start$strings')})
			(call $eval-start$rest))
		(start $eval-start))`;
	writeFileSync(file('out'), wat);
	run('wasm-opt', file('out'), '-g', '-o', output);
} finally {
	rmSync(dir, { recursive: true });
}
