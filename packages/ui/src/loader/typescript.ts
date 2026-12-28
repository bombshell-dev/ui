/**
 * TypeScript, TSX and JSX, run with `@nibling/typestrip`'s downlevel mode, which also runs the syntax Node's own type
 * stripping refuses (`enum`, instantiated `namespace`, parameter properties) and writes JSX for an automatic or
 * classic runtime.
 *
 * A `.tsx` or `.jsx` file's JSX runtime comes from, in order: its own `@jsxImportSource`, `@jsxRuntime`, `@jsx` or
 * `@jsxFrag` pragma; the nearest `tsconfig.json`'s `jsx` and `jsxImportSource` (following `extends`); and last
 * the nearest `package.json`'s dependencies, when exactly one of them is a JSX runtime that this loader knows.
 *
 * @module
 */
import { transformSync, type JsxOptions } from '@nibling/typestrip';
import { existsSync, readFileSync } from 'node:fs';
import {
	createRequire,
	findPackageJSON,
	type LoadFnOutput,
	type LoadHookContext,
	type ModuleFormat,
	type RegisterHooksOptions,
} from 'node:module';
import { fileURLToPath } from 'node:url';

/** The extensions this loader runs, and the format each one fixes, where it fixes one. */
const extensions = new Map<string, ModuleFormat | undefined>([
	['.ts', undefined],
	['.mts', 'module'],
	['.cts', 'commonjs'],
	['.tsx', undefined],
	['.jsx', undefined],
]);

/** The dependencies that are JSX runtimes with an automatic runtime, and the import source of each. */
const runtimes = new Map([
	['preact', 'preact'],
	['react', 'react'],
	['vue', 'vue'],
	['hono', 'hono/jsx'],
]);

/** The dependencies whose JSX needs their own compiler, which no runtime import can stand in for. */
const compiled = new Set(['solid-js', 'svelte']);

const decoder = new TextDecoder();

/** Thrown for a `.tsx` or `.jsx` file whose project names no one JSX runtime to write its JSX for. */
export class JsxRuntimeError extends Error {
	override name = 'JsxRuntimeError';
	/** The file's URL. */
	readonly url: string;
	/** Why no runtime was chosen. */
	readonly reason: string;

	constructor({ url, reason }: { url: string; reason: string }) {
		super(
			`Cannot run the JSX in ${url}: ${reason}. Set "jsx": "react-jsx" and "jsxImportSource" in tsconfig.json, or add a @jsxImportSource pragma to the file.`,
		);
		this.url = url;
		this.reason = reason;
	}
}

function extensionOf(url: string): string {
	const { pathname } = new URL(url);
	const dot = pathname.lastIndexOf('.');
	return dot > pathname.lastIndexOf('/') ? pathname.slice(dot).toLowerCase() : '';
}

/** Reads JSON with comments and trailing commas, as `tsconfig.json` allows. */
function parseJSONC(text: string): unknown {
	let json = '';
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (char === '"') {
			const end = /"(?:[^"\\]|\\.)*"/y;
			end.lastIndex = i;
			const string = end.exec(text)?.[0] ?? text.slice(i);
			json += string;
			i += string.length - 1;
		} else if (char === '/' && text[i + 1] === '/') {
			const end = text.indexOf('\n', i);
			i = end === -1 ? text.length : end - 1;
		} else if (char === '/' && text[i + 1] === '*') {
			const end = text.indexOf('*/', i + 2);
			i = end === -1 ? text.length : end + 1;
		} else {
			json += char;
		}
	}
	return JSON.parse(json.replace(/,(\s*[}\]])/g, '$1'));
}

interface CompilerOptions {
	jsx?: string;
	jsxImportSource?: string;
	jsxFactory?: string;
	jsxFragmentFactory?: string;
}

/** `path`'s compiler options, after those of every config it extends. */
function compilerOptionsOf(path: string, seen = new Set<string>()): CompilerOptions {
	if (seen.has(path)) {
		return {};
	}
	seen.add(path);
	const config = parseJSONC(readFileSync(path, 'utf8')) as {
		extends?: string | string[];
		compilerOptions?: CompilerOptions;
	};
	const require = createRequire(path);
	const bases = config.extends === undefined ? [] : [config.extends].flat();
	const inherited = bases.map((base) => {
		const specifier = base.startsWith('.') && !base.endsWith('.json') ? `${base}.json` : base;
		try {
			return compilerOptionsOf(require.resolve(specifier), seen);
		} catch {
			return compilerOptionsOf(require.resolve(`${specifier}/tsconfig.json`), seen);
		}
	});
	return Object.assign({}, ...inherited, config.compilerOptions);
}

/** The nearest `tsconfig.json` at or above `url`'s directory. */
function nearestTSConfig(url: string): string | undefined {
	for (let directory = new URL('./', url); ; directory = new URL('../', directory)) {
		const candidate = new URL('tsconfig.json', directory);
		if (existsSync(candidate)) {
			return fileURLToPath(candidate);
		}
		if (directory.pathname === '/') {
			return undefined;
		}
	}
}

/** What a JSX runtime's options would be from `tsconfig.json`, or nothing when it names no runtime to import. */
function fromTSConfig(options: CompilerOptions): JsxOptions | undefined {
	switch (options.jsx?.toLowerCase()) {
		case 'react-jsx':
		case 'react-jsxdev':
			return { runtime: 'automatic', importSource: options.jsxImportSource ?? 'react' };
		case 'react':
			return {
				runtime: 'classic',
				pragma: options.jsxFactory ?? 'React.createElement',
				pragmaFrag: options.jsxFragmentFactory ?? 'React.Fragment',
			};
		default:
			// `preserve` hands JSX to another compiler, and is no runtime to import.
			return undefined;
	}
}

/** The automatic runtime that `package.json`'s dependencies name, when they name exactly one. */
function fromPackageJSON(url: string, path: string | undefined): JsxOptions {
	const manifest = (path ? JSON.parse(readFileSync(path, 'utf8')) : {}) as Record<
		string,
		Record<string, string> | undefined
	>;
	const names = new Set(
		['dependencies', 'devDependencies', 'peerDependencies'].flatMap((field) =>
			Object.keys(manifest[field] ?? {}),
		),
	);
	const found = [...runtimes.keys()].filter((name) => names.has(name));
	if (found.length === 1) {
		return { runtime: 'automatic', importSource: runtimes.get(found[0]!)! };
	}
	const needsCompiler = [...compiled].filter((name) => names.has(name));
	const reason =
		found.length > 1
			? `${path} depends on ${found.join(' and ')}, so its JSX runtime is ambiguous`
			: needsCompiler.length > 0
				? `${needsCompiler.join(' and ')} JSX needs its own compiler`
				: `no tsconfig.json or dependency names a JSX runtime`;
	throw new JsxRuntimeError({ url, reason });
}

/** Each directory's JSX options, as the files in it share them. */
const jsxCache = new Map<string, JsxOptions>();

function jsxOptionsOf(url: string, source: string): JsxOptions | true {
	// A file's pragma overrides any option the loader passes, so the loader looks no further.
	if (/@jsx(?:ImportSource|Runtime|Frag)?\s/.test(source)) {
		return true;
	}
	const directory = new URL('./', url).href;
	let options = jsxCache.get(directory);
	if (options === undefined) {
		const tsconfig = nearestTSConfig(url);
		options =
			(tsconfig ? fromTSConfig(compilerOptionsOf(tsconfig)) : undefined) ??
			fromPackageJSON(url, findPackageJSON(url));
		jsxCache.set(directory, options);
	}
	return options;
}

/** The format `url` runs as: one its extension fixes, else its package's `type`, as Node reads `.js`. */
function formatOf(url: string, extension: string): ModuleFormat {
	const fixed = extensions.get(extension);
	if (fixed) {
		return fixed;
	}
	const packageJSON = findPackageJSON(url);
	const type = packageJSON
		? (JSON.parse(readFileSync(packageJSON, 'utf8')) as { type?: string }).type
		: undefined;
	return type === 'commonjs' ? 'commonjs' : 'module';
}

/** A load hook that runs `.ts`, `.mts`, `.cts`, `.tsx` and `.jsx` files outside `node_modules`. */
// oxlint-disable-next-line bombshell-dev/max-params -- Node's load hook signature.
export const typescript: NonNullable<RegisterHooksOptions['load']> = (
	url: string,
	context: LoadHookContext,
	nextLoad,
): LoadFnOutput => {
	const extension = extensionOf(url);
	// Node refuses to strip types under node_modules, and so does this loader: packages publish JavaScript.
	if (
		!extensions.has(extension) ||
		!url.startsWith('file:') ||
		url.includes('/node_modules/') ||
		context.importAttributes?.type !== undefined
	) {
		return nextLoad(url, context);
	}
	const format = formatOf(url, extension);
	const bytes = readFileSync(new URL(url));
	const text = decoder.decode(bytes);
	const jsx = extension === '.tsx' || extension === '.jsx' ? jsxOptionsOf(url, text) : false;
	const { code, map } = transformSync(text, { mode: 'downlevel', jsx, sourceMap: { source: url } });
	const inlineMap = map
		? `\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(JSON.stringify(map)).toString('base64')}`
		: '';
	return { format, source: code + inlineMap, shortCircuit: true };
};
