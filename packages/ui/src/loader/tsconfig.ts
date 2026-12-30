/**
 * The JSX settings in a project's `tsconfig.json`, read as `tsc` reads them: JSON with comments and trailing
 * commas, `extends` (a path, a package, or a list of either, later ones winning), and, for a solution-style config
 * that names no JSX settings itself, its `references`.
 *
 * @module
 */
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface CompilerOptions {
	jsx?: string;
	jsxImportSource?: string;
	jsxFactory?: string;
	jsxFragmentFactory?: string;
}

interface TSConfig {
	extends?: string | string[];
	compilerOptions?: CompilerOptions;
	references?: { path?: string }[];
}

/** Thrown for a `tsconfig.json` that can't be read, or whose `extends` names no config. */
export class TSConfigError extends Error {
	override name = 'TSConfigError';
	/** The config's URL. */
	readonly url: string;

	constructor({ url, message, cause }: { url: URL; message: string; cause?: unknown }) {
		super(`${url.href}: ${message}`, { cause });
		this.url = url.href;
	}
}

/** Reads JSON with comments and trailing commas, as `tsconfig.json` allows. An empty file is `{}`. */
export function parseJSONC(text: string): unknown {
	let json = '';
	for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
		const char = text[i]!;
		if (char === '"') {
			const string = /"(?:[^"\\]|\\.)*"/y;
			string.lastIndex = i;
			const literal = string.exec(text)?.[0] ?? text.slice(i);
			json += literal;
			i += literal.length - 1;
		} else if (char === '/' && text[i + 1] === '/') {
			const end = text.indexOf('\n', i);
			i = end === -1 ? text.length : end - 1;
		} else if (char === '/' && text[i + 1] === '*') {
			const end = text.indexOf('*/', i + 2);
			i = end === -1 ? text.length : end + 1;
		} else if (char === '}' || char === ']') {
			// A trailing comma, with or without comments after it, goes when its bracket closes.
			json = json.replace(/,\s*$/, '') + char;
		} else {
			json += char;
		}
	}
	return json.trim() === '' ? {} : JSON.parse(json);
}

function isFile(url: URL): boolean {
	return existsSync(url) && statSync(url).isFile();
}

/** The directories from `url`'s own up to the root. */
function* ancestors(url: URL): Generator<URL> {
	for (let directory = new URL('./', url); ; directory = new URL('../', directory)) {
		yield directory;
		if (new URL('../', directory).href === directory.href) {
			return;
		}
	}
}

const configs = new Map<string, TSConfig>();

function readConfig(url: URL): TSConfig {
	let config = configs.get(url.href);
	if (config === undefined) {
		try {
			config = parseJSONC(readFileSync(url, 'utf8')) as TSConfig;
		} catch (cause) {
			throw new TSConfigError({
				url,
				message: `can't be read: ${(cause as Error).message}`,
				cause,
			});
		}
		configs.set(url.href, config);
	}
	return config;
}

/** The config file that `specifier`, in `from`'s `extends`, names, as `tsc` finds it. */
function resolveExtends(specifier: string, from: URL): URL {
	const candidates: URL[] = [];
	if (specifier.startsWith('.') || specifier.startsWith('/') || /^[a-z]:[\\/]/i.test(specifier)) {
		const url = specifier.startsWith('.') ? new URL(specifier, from) : pathToFileURL(specifier);
		candidates.push(url, new URL(`${url.href}.json`));
	} else {
		// A package: its file, or its `package.json` "tsconfig" field, or its tsconfig.json. Read from node_modules,
		// as `tsc` does, so a package's `exports` needn't list its configs.
		for (const directory of ancestors(from)) {
			const base = new URL(`node_modules/${specifier}`, directory);
			const manifest = new URL(`${base.href}/package.json`);
			const field = isFile(manifest)
				? (JSON.parse(readFileSync(manifest, 'utf8')) as { tsconfig?: string }).tsconfig
				: undefined;
			candidates.push(
				base,
				new URL(`${base.href}.json`),
				...(field ? [new URL(field, `${base.href}/`)] : []),
				new URL(`${base.href}/tsconfig.json`),
			);
		}
	}
	const found = candidates.find(isFile);
	if (!found) {
		throw new TSConfigError({ url: from, message: `can't find "${specifier}", which it extends` });
	}
	// The real path, as tsc reads it: with pnpm, a config package's own dependencies sit beside its real directory,
	// not beside the symlink in the app's node_modules.
	return pathToFileURL(realpathSync(found));
}

const resolved = new Map<string, CompilerOptions>();

/** `url`'s compiler options, after those of every config it extends. */
export function compilerOptionsOf(url: URL, stack: readonly string[] = []): CompilerOptions {
	const cached = resolved.get(url.href);
	if (cached) {
		return cached;
	}
	if (stack.includes(url.href)) {
		throw new TSConfigError({ url, message: `extends itself through ${stack.join(' → ')}` });
	}
	const config = readConfig(url);
	const bases = config.extends === undefined ? [] : [config.extends].flat();
	const inherited = bases.map((base) =>
		compilerOptionsOf(resolveExtends(base, url), [...stack, url.href]),
	);
	const options: CompilerOptions = Object.assign({}, ...inherited, config.compilerOptions);
	resolved.set(url.href, options);
	return options;
}

/**
 * The JSX settings of the config at `url`: its own (with what it extends), or else those of the first config it
 * references that has any, as a solution-style `tsconfig.json` hands its sources to `tsconfig.app.json`.
 */
export function jsxCompilerOptionsOf(url: URL): CompilerOptions {
	const options = compilerOptionsOf(url);
	if (options.jsx !== undefined) {
		return options;
	}
	for (const reference of readConfig(url).references ?? []) {
		if (typeof reference.path !== 'string') {
			continue;
		}
		const target = new URL(reference.path, url);
		const file = isFile(target)
			? target
			: new URL(`${target.href.replace(/\/$/, '')}/tsconfig.json`);
		if (isFile(file) && compilerOptionsOf(file).jsx !== undefined) {
			return compilerOptionsOf(file);
		}
	}
	return options;
}

/** The nearest `tsconfig.json` at or above the directory of the file at `url`. */
export function nearestTSConfig(url: string): URL | undefined {
	for (const directory of ancestors(new URL(url))) {
		const candidate = new URL('tsconfig.json', directory);
		if (isFile(candidate)) {
			return candidate;
		}
	}
	return undefined;
}

/** The nearest `package.json` at or above the directory of the file at `url` that `accept` takes. */
export function nearestPackageJSON(
	url: string,
	accept: (manifest: Record<string, unknown>) => boolean = () => true,
): { url: URL; manifest: Record<string, unknown> } | undefined {
	for (const directory of ancestors(new URL(url))) {
		const candidate = new URL('package.json', directory);
		if (isFile(candidate)) {
			const manifest = readManifest(candidate);
			if (accept(manifest)) {
				return { url: candidate, manifest };
			}
		}
	}
	return undefined;
}

const manifests = new Map<string, Record<string, unknown>>();

function readManifest(url: URL): Record<string, unknown> {
	let manifest = manifests.get(url.href);
	if (manifest === undefined) {
		try {
			manifest = JSON.parse(readFileSync(url, 'utf8')) as Record<string, unknown>;
		} catch {
			manifest = {};
		}
		manifests.set(url.href, manifest);
	}
	return manifest;
}
