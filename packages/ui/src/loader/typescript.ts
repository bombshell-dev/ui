/**
 * TypeScript, TSX and JSX, run with `@nibling/typestrip`'s downlevel mode, which also runs the syntax Node's own type
 * stripping refuses (`enum`, instantiated `namespace`, parameter properties) and writes JSX for an automatic or
 * classic runtime.
 *
 * A `.tsx` or `.jsx` file's JSX runtime comes from the nearest `tsconfig.json`'s `jsx`, `jsxImportSource`,
 * `jsxFactory` and `jsxFragmentFactory` (see `./tsconfig.ts`), or, where no config names a runtime, from the nearest
 * `package.json` with dependencies, when exactly one of them is a JSX runtime this loader knows. Pragmas in the
 * file's leading comments (`@jsxImportSource`, `@jsxRuntime`, `@jsx`, `@jsxFrag`) override either, one by one.
 *
 * `react-jsxdev` writes the production runtime, which typestrip's only automatic runtime is. `.jsx` files are read
 * with the `.tsx` grammar, so type syntax in them is accepted and erased.
 *
 * @module
 */
import { transformSync, type JsxOptions, type Result } from '@nibling/typestrip';
import { readFileSync } from 'node:fs';
import type {
	LoadFnOutput,
	LoadHookContext,
	ModuleFormat,
	RegisterHooksOptions,
} from 'node:module';
import { compileFunction } from 'node:vm';
import {
	jsxCompilerOptionsOf,
	nearestPackageJSON,
	nearestTSConfig,
	type CompilerOptions,
} from './tsconfig.ts';

/** The extensions this loader runs, and the format each one fixes, where it fixes one. */
const extensions = new Map<string, ModuleFormat | undefined>([
	['.ts', undefined],
	['.mts', 'module'],
	['.cts', 'commonjs'],
	// A JSX runtime is imported, so JSX runs as a module, whatever the package's type. CommonJS callers can
	// still `require()` it.
	['.tsx', 'module'],
	['.jsx', 'module'],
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

const dependencyFields = ['dependencies', 'devDependencies', 'peerDependencies'];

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

/** A runtime's options from `tsconfig.json`, or nothing when it names no runtime to import. */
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
			// `preserve` and `react-native` hand JSX to another compiler, and name no runtime to import.
			return undefined;
	}
}

/** The automatic runtime that the nearest `package.json` with dependencies names, when it names exactly one. */
function fromPackageJSON(url: string): JsxOptions {
	// The nearest package.json can be one that only sets `type`, so the search goes on to one with dependencies.
	const found = nearestPackageJSON(url, (manifest) =>
		dependencyFields.some((field) => field in manifest),
	);
	const names = new Set(
		dependencyFields.flatMap((field) =>
			Object.keys((found?.manifest[field] as object | undefined) ?? {}),
		),
	);
	const matches = [...runtimes.keys()].filter((name) => names.has(name));
	if (matches.length === 1) {
		return { runtime: 'automatic', importSource: runtimes.get(matches[0]!)! };
	}
	const needsCompiler = [...compiled].filter((name) => names.has(name));
	const reason =
		matches.length > 1
			? `${found!.url.href} depends on ${matches.join(' and ')}, so its JSX runtime is ambiguous`
			: needsCompiler.length > 0
				? `${needsCompiler.join(' and ')} JSX needs its own compiler`
				: 'no tsconfig.json or dependency names a JSX runtime';
	throw new JsxRuntimeError({ url, reason });
}

/** Each directory's JSX options, as the files in it share them. */
const jsxCache = new Map<string, JsxOptions>();

function projectJsxOptions(url: string): JsxOptions {
	const directory = new URL('./', url).href;
	let options = jsxCache.get(directory);
	if (options === undefined) {
		const tsconfig = nearestTSConfig(url);
		options =
			(tsconfig ? fromTSConfig(jsxCompilerOptionsOf(tsconfig)) : undefined) ?? fromPackageJSON(url);
		jsxCache.set(directory, options);
	}
	return options;
}

/** Whether the comments before `source`'s first token hold a JSX pragma, where typestrip reads them. */
function hasLeadingPragma(source: string): boolean {
	const leading = /^(?:#![^\n]*\n)?(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/.exec(source)?.[0] ?? '';
	return /@jsx(?:ImportSource|Runtime|Frag)?\s/.test(leading);
}

/**
 * The JSX options for the file at `url`. A file whose project names no runtime can still name its own with a
 * pragma: then typestrip's defaults stand in for the project's, and the pragma overrides them.
 */
function jsxOptionsOf(url: string, source: string): JsxOptions | true {
	try {
		return projectJsxOptions(url);
	} catch (error) {
		if (error instanceof JsxRuntimeError && hasLeadingPragma(source)) {
			return true;
		}
		throw error;
	}
}

/** Whether `code` parses as a CommonJS module body, as Node's syntax detection asks of a typeless package. */
function parsesAsCommonJS(code: string): boolean {
	try {
		compileFunction(code, ['exports', 'require', 'module', '__filename', '__dirname']);
		return true;
	} catch {
		return false;
	}
}

/**
 * The format `url` runs as: one its extension fixes, else its package's `type`, else (with no `type`) CommonJS
 * when the code parses as CommonJS, and a module when it doesn't, as Node detects a `.ts` or `.js` file's format.
 */
function formatOf(
	url: string,
	{ extension, code }: { extension: string; code: string },
): ModuleFormat {
	const fixed = extensions.get(extension);
	if (fixed) {
		return fixed;
	}
	const type = nearestPackageJSON(url)?.manifest.type;
	if (type === 'module' || type === 'commonjs') {
		return type;
	}
	return parsesAsCommonJS(code) ? 'commonjs' : 'module';
}

/** Thrown for a file typestrip can't read, naming the file, and the line and column where typestrip gives them. */
export class TypeScriptSyntaxError extends SyntaxError {
	override name = 'SyntaxError';
	/** The file's URL. */
	readonly url: string;
	/** The 1-based `line:column` of the syntax, when typestrip reports where it is. */
	readonly position: string | undefined;

	constructor({ url, position, cause }: { url: string; position?: string; cause: SyntaxError }) {
		super(
			`${cause.message.replace(/^typestrip: /, '')} in ${url}${position ? `:${position}` : ''}`,
			{ cause },
		);
		this.url = url;
		this.position = position;
	}
}

/** The 1-based `line:column` at UTF-16 `offset` in `text`. */
function positionOf(text: string, offset: number): string {
	const before = text.slice(0, offset);
	return `${before.split('\n').length}:${offset - before.lastIndexOf('\n')}`;
}

function transform(
	url: string,
	{ text, jsx }: { text: string; jsx: JsxOptions | boolean },
): Result {
	try {
		return transformSync(text, { mode: 'downlevel', jsx, sourceMap: { source: url } });
	} catch (error) {
		if (!(error instanceof SyntaxError)) {
			throw error;
		}
		// Unsupported syntax carries its offsets. A parse failure carries none, so it names only the file.
		const { start } = error as { start?: number };
		throw new TypeScriptSyntaxError({
			url,
			position: typeof start === 'number' ? positionOf(text, start) : undefined,
			cause: error,
		});
	}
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
	// The source comes from the hooks after this one, so a loader that serves files from elsewhere still works.
	// Naming a format keeps Node's own loader from rejecting `.tsx` and `.jsx`.
	const { source } = nextLoad(url, { ...context, format: 'module' });
	const bytes = source ?? readFileSync(new URL(url));
	const text = typeof bytes === 'string' ? bytes : decoder.decode(bytes);
	const jsx = extension === '.tsx' || extension === '.jsx' ? jsxOptionsOf(url, text) : false;
	const { code, map } = transform(url, { text, jsx });
	const inlineMap = map
		? `\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(JSON.stringify(map)).toString('base64')}`
		: '';
	return {
		format: formatOf(url, { extension, code }),
		source: code + inlineMap,
		shortCircuit: true,
	};
};
