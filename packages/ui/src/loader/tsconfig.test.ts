import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
	compilerOptionsOf,
	jsxCompilerOptionsOf,
	nearestTSConfig,
	parseJSONC,
} from './tsconfig.ts';

const projects: URL[] = [];

async function project(files: Record<string, string>): Promise<URL> {
	const directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/tsconfig-`)}/`);
	projects.push(directory);
	for (const [path, text] of Object.entries(files)) {
		const url = new URL(path, directory);
		await mkdir(new URL('./', url), { recursive: true });
		await writeFile(url, text);
	}
	return directory;
}

afterAll(async () => {
	await Promise.all(projects.map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('parseJSONC', () => {
	it('reads comments and trailing commas, but not inside strings', () => {
		expect(
			parseJSONC(`\uFEFF{
				// a line comment
				"a": "// not a comment, /* nor this */",
				/* a block
				   comment */
				"b": ["x,", "y",],
				"c": "a \\" quote",
			}`),
		).toEqual({ a: '// not a comment, /* nor this */', b: ['x,', 'y'], c: 'a " quote' });
	});

	it('drops a trailing comma that a comment follows, or that is left by a commented-out last option', () => {
		expect(
			parseJSONC(`{
				"a": "preact", // use preact
			}`),
		).toEqual({ a: 'preact' });
		expect(
			parseJSONC(`{
				"a": [1, 2, /* 3 */],
				"b": 1,
				// "c": 2
			}`),
		).toEqual({ a: [1, 2], b: 1 });
	});

	it('reads an empty file as an empty config', () => {
		expect(parseJSONC('')).toEqual({});
		expect(parseJSONC('\uFEFF  \n')).toEqual({});
	});
});

describe('compilerOptionsOf', () => {
	it('applies a list of bases in order, then its own options', async () => {
		const directory = await project({
			'a.json': '{ "compilerOptions": { "jsx": "react", "jsxFactory": "a" } }',
			'b.json': '{ "compilerOptions": { "jsxFactory": "b" } }',
			'tsconfig.json':
				'{ "extends": ["./a", "./b.json"], "compilerOptions": { "jsxImportSource": "own" } }',
		});
		expect(compilerOptionsOf(new URL('tsconfig.json', directory))).toEqual({
			jsx: 'react',
			jsxFactory: 'b',
			jsxImportSource: 'own',
		});
	});

	it('keeps a shared base for every config that extends it', async () => {
		const directory = await project({
			'c.json': '{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "c" } }',
			'a.json': '{ "extends": "./c", "compilerOptions": { "jsxImportSource": "a" } }',
			'b.json': '{ "extends": "./c" }',
			'tsconfig.json': '{ "extends": ["./a", "./b"] }',
		});
		// b brings c's options back after a's, as tsc applies them.
		expect(compilerOptionsOf(new URL('tsconfig.json', directory)).jsxImportSource).toBe('c');
	});

	it("reads a package's config from node_modules, without its exports listing it", async () => {
		const directory = await project({
			'node_modules/@scope/base/package.json':
				'{ "exports": { ".": "./index.js" }, "tsconfig": "./config.json" }',
			'node_modules/@scope/base/config.json':
				'{ "compilerOptions": { "jsxImportSource": "field" } }',
			'node_modules/plain/package.json': '{ "exports": { ".": "./index.js" } }',
			'node_modules/plain/tsconfig.json': '{ "compilerOptions": { "jsx": "react-jsx" } }',
			'node_modules/plain/strict.json': '{ "compilerOptions": { "jsxFactory": "strict" } }',
			'src/tsconfig.json': '{ "extends": ["plain", "plain/strict", "@scope/base"] }',
		});
		expect(compilerOptionsOf(new URL('src/tsconfig.json', directory))).toEqual({
			jsx: 'react-jsx',
			jsxFactory: 'strict',
			jsxImportSource: 'field',
		});
	});

	it("follows a pnpm config package to a base among its own dependencies, through the package's real path", async () => {
		const directory = await project({
			'node_modules/.pnpm/cfg@1/node_modules/cfg/tsconfig.json': '{ "extends": "base" }',
			'node_modules/.pnpm/cfg@1/node_modules/base/tsconfig.json':
				'{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "preact" } }',
			'tsconfig.json': '{ "extends": "cfg" }',
		});
		await symlink(
			new URL('node_modules/.pnpm/cfg@1/node_modules/cfg/', directory),
			new URL('node_modules/cfg', directory),
			'dir',
		);
		expect(compilerOptionsOf(new URL('tsconfig.json', directory))).toEqual({
			jsx: 'react-jsx',
			jsxImportSource: 'preact',
		});
	});

	it("names a base it can't find, and a cycle", async () => {
		const directory = await project({
			'missing.json': '{ "extends": "./nope.json" }',
			'one.json': '{ "extends": "./two" }',
			'two.json': '{ "extends": "./one" }',
			'broken.json': '{ "compilerOptions": ',
		});
		expect(() => compilerOptionsOf(new URL('missing.json', directory))).toThrow(
			`can't find "./nope.json", which it extends`,
		);
		expect(() => compilerOptionsOf(new URL('one.json', directory))).toThrow('extends itself');
		expect(() => compilerOptionsOf(new URL('broken.json', directory))).toThrow("can't be read");
	});
});

describe('jsxCompilerOptionsOf', () => {
	it("follows a solution-style config's references to the first that sets jsx", async () => {
		const directory = await project({
			'tsconfig.json': `{
				"files": [],
				"references": [{ "path": "./tsconfig.node.json" }, { "path": "./app" }]
			}`,
			'tsconfig.node.json': '{ "compilerOptions": {} }',
			'app/tsconfig.json':
				'{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "@emotion/react" } }',
		});
		expect(jsxCompilerOptionsOf(new URL('tsconfig.json', directory))).toMatchObject({
			jsxImportSource: '@emotion/react',
		});
	});
});

describe('nearestTSConfig', () => {
	it('finds the config at or above a file, and stops at the root', async () => {
		const directory = await project({ 'tsconfig.json': '{}', 'src/deep/app.tsx': '' });
		expect(nearestTSConfig(new URL('src/deep/app.tsx', directory).href)?.href).toBe(
			new URL('tsconfig.json', directory).href,
		);
		expect(nearestTSConfig('file:///no-such-directory/app.tsx')).toBeUndefined();
	});
});
