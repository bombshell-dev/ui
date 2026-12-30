import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';

const loader = new URL('../loader.ts', import.meta.url).href;
const projects: URL[] = [];

/** A JSX runtime that prints what it was asked to make, as a package with a `jsx-runtime` export. */
const fakeRuntime = (name: string): Record<string, string> => ({
	[`node_modules/${name}/package.json`]: JSON.stringify({
		name,
		type: 'module',
		exports: { './jsx-runtime': './jsx-runtime.js' },
	}),
	[`node_modules/${name}/jsx-runtime.js`]: `
		export const jsx = (type, props) =>
			typeof type === 'function' ? type(props) : { runtime: ${JSON.stringify(name)}, type, props };
		export const jsxs = jsx;
		export const Fragment = 'fragment';
	`,
});

/** A classic runtime: `h` and `Fragment`, as Preact names them. */
const classicRuntime = (name: string): Record<string, string> => ({
	[`node_modules/${name}/package.json`]: JSON.stringify({
		name,
		type: 'module',
		exports: './index.js',
	}),
	[`node_modules/${name}/index.js`]: `
		export const h = (type, props, ...children) =>
			typeof type === 'function' ? type({ ...props, children }) : { runtime: 'classic', type, children };
		export const Fragment = 'fragment';
	`,
});

/** Writes `files` into a new directory, and gives its URL. */
async function project(files: Record<string, string>): Promise<URL> {
	const directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/loader-`)}/`);
	projects.push(directory);
	for (const [path, text] of Object.entries(files)) {
		const url = new URL(path, directory);
		await mkdir(new URL('./', url), { recursive: true });
		await writeFile(url, text);
	}
	return directory;
}

/** Runs `entry` in `directory` with the loader, and gives what it printed, or its error output. */
async function run(directory: URL, entry: string): Promise<unknown> {
	try {
		const { stdout } = await promisify(execFile)(process.execPath, [
			'--no-warnings',
			'--import',
			loader,
			fileURLToPath(new URL(entry, directory)),
		]);
		return JSON.parse(stdout);
	} catch (error) {
		return { error: (error as { stderr: string }).stderr };
	}
}

afterAll(async () => {
	await Promise.all(projects.map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('TypeScript', () => {
	it("runs syntax Node's type stripping refuses", async () => {
		const directory = await project({
			'package.json': '{ "type": "module" }',
			'app.ts': `
				enum Color { Red, Blue }
				class Point { constructor(public x: number) {} }
				console.log(JSON.stringify([Color.Blue, new Point(2).x]));
			`,
		});
		expect(await run(directory, 'app.ts')).toEqual([1, 2]);
	});

	it('runs .cts as CommonJS and .mts as a module', async () => {
		const directory = await project({
			'package.json': '{ "type": "commonjs" }',
			'lib.cts': 'const value: number = 1; module.exports = { value };',
			'app.mts': `
				import { createRequire } from 'node:module';
				const { value } = createRequire(import.meta.url)('./lib.cts') as { value: number };
				console.log(JSON.stringify(value));
			`,
		});
		expect(await run(directory, 'app.mts')).toBe(1);
	});

	it("detects a typeless package's format as Node does, for require() and import", async () => {
		const directory = await project({
			'package.json': '{}',
			'common.ts': 'enum E { A = 1 } module.exports = { a: E.A as number };',
			'esm.ts': 'enum E { B = 2 } export const b: number = E.B;',
			'app.cjs': `
				const { a } = require('./common.ts');
				import('./esm.ts').then(({ b }) => console.log(JSON.stringify([a, b])));
			`,
		});
		expect(await run(directory, 'app.cjs')).toEqual([1, 2]);
	});

	it("keeps each line's number, so stack traces point at the source", async () => {
		const directory = await project({
			'package.json': '{ "type": "module" }',
			'app.ts': [
				'enum Color { Red }',
				'class Point {',
				'	constructor(public x: number) {}',
				'}',
				'console.log(JSON.stringify(new Error().stack!.split("\\n")[1]!.match(/app\\.ts:(\\d+)/)![1]));',
			].join('\n'),
		});
		expect(await run(directory, 'app.ts')).toBe('5');
	});

	it("names the file typestrip can't parse", async () => {
		const directory = await project({
			'package.json': '{ "type": "module" }',
			'broken.ts': 'let a = 1;\nlet b: = ;\n',
			'app.mjs': "import './broken.ts';",
		});
		expect(await run(directory, 'app.mjs')).toMatchObject({
			error: expect.stringContaining(
				`SyntaxError: could not parse input in ${new URL('broken.ts', directory).href}`,
			),
		});
	});

	it('leaves files under node_modules to Node, which refuses to strip them', async () => {
		const directory = await project({
			'package.json': '{ "type": "module" }',
			'node_modules/typed/package.json':
				'{ "name": "typed", "type": "module", "exports": "./index.ts" }',
			'node_modules/typed/index.ts': 'enum E { A } export default E.A;',
			'app.mjs': "import a from 'typed'; console.log(a);",
		});
		expect(await run(directory, 'app.mjs')).toMatchObject({
			error: expect.stringContaining('ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING'),
		});
	});
});

describe('TSX and JSX', () => {
	const app = `
		const Greeting = (props: { name: string }) => <p>{props.name}</p>;
		console.log(JSON.stringify(<Greeting name="Ada" />));
	`;

	it("writes JSX for tsconfig.json's jsxImportSource, through extends", async () => {
		const directory = await project({
			...fakeRuntime('tsconfig-runtime'),
			'package.json': '{ "type": "module", "dependencies": { "react": "*" } }',
			'tsconfig.base.json': `{
				// comments and trailing commas are allowed
				"compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "tsconfig-runtime", },
			}`,
			'tsconfig.json': '{ "extends": "./tsconfig.base" }',
			'src/app.tsx': app,
		});
		expect(await run(directory, 'src/app.tsx')).toEqual({
			runtime: 'tsconfig-runtime',
			type: 'p',
			props: { children: 'Ada' },
		});
	});

	it('falls back to the one JSX runtime package.json depends on', async () => {
		const directory = await project({
			...fakeRuntime('preact'),
			'package.json': '{ "type": "module", "dependencies": { "preact": "*", "@clack/ui": "*" } }',
			'app.tsx': app,
		});
		expect(await run(directory, 'app.tsx')).toMatchObject({ runtime: 'preact', type: 'p' });
	});

	it('writes the JSX in a .jsx file the same way', async () => {
		const directory = await project({
			...fakeRuntime('preact'),
			'package.json': '{ "type": "module", "dependencies": { "preact": "*" } }',
			'app.jsx': `
				const Greeting = (props) => <p>{props.name}</p>;
				console.log(JSON.stringify(<Greeting name="Ada" />));
			`,
		});
		expect(await run(directory, 'app.jsx')).toEqual({
			runtime: 'preact',
			type: 'p',
			props: { children: 'Ada' },
		});
	});

	it('writes a classic runtime from tsconfig.json, factory and fragment factory included', async () => {
		const directory = await project({
			...classicRuntime('classic'),
			'package.json': '{ "type": "module" }',
			'tsconfig.json':
				'{ "compilerOptions": { "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment" } }',
			'app.tsx': `
				import { h, Fragment } from 'classic';
				console.log(JSON.stringify(<><p>a</p></>));
			`,
		});
		expect(await run(directory, 'app.tsx')).toEqual({
			runtime: 'classic',
			type: 'fragment',
			children: [{ runtime: 'classic', type: 'p', children: ['a'] }],
		});
	});

	it('writes the automatic runtime for react-jsxdev, and reads package.json when tsconfig.json preserves JSX', async () => {
		const dev = await project({
			...fakeRuntime('dev-runtime'),
			'package.json': '{ "type": "module" }',
			'tsconfig.json':
				'{ "compilerOptions": { "jsx": "react-jsxdev", "jsxImportSource": "dev-runtime" } }',
			'app.tsx': app,
		});
		const preserve = await project({
			...fakeRuntime('preact'),
			'package.json': '{ "type": "module", "dependencies": { "preact": "*" } }',
			'tsconfig.json': '{ "compilerOptions": { "jsx": "preserve" } }',
			'app.tsx': app,
		});
		expect(await run(dev, 'app.tsx')).toMatchObject({ runtime: 'dev-runtime' });
		expect(await run(preserve, 'app.tsx')).toMatchObject({ runtime: 'preact' });
	});

	it('runs JSX as a module in a CommonJS package', async () => {
		const directory = await project({
			...fakeRuntime('preact'),
			'package.json': '{ "type": "commonjs", "dependencies": { "preact": "*" } }',
			'app.tsx': app,
		});
		expect(await run(directory, 'app.tsx')).toMatchObject({ runtime: 'preact', type: 'p' });
	});

	it('reads dependencies past a package.json that only sets type', async () => {
		const directory = await project({
			...fakeRuntime('preact'),
			'package.json': '{ "dependencies": { "preact": "*" } }',
			'src/package.json': '{ "type": "module" }',
			'src/app.tsx': app,
		});
		expect(await run(directory, 'src/app.tsx')).toMatchObject({ runtime: 'preact' });
	});

	it("keeps the project's runtime for a partial pragma, and for pragma-like text outside the leading comments", async () => {
		const directory = await project({
			...classicRuntime('classic'),
			'package.json': '{ "type": "module" }',
			'tsconfig.json': '{ "compilerOptions": { "jsx": "react", "jsxFactory": "h" } }',
			'frag.tsx': `/** @jsxFrag Fragment */
				import { h, Fragment } from 'classic';
				console.log(JSON.stringify(<><p /></>));
			`,
			'string.tsx': `
				import { h } from 'classic';
				const help = 'add a @jsx pragma';
				console.log(JSON.stringify(<p>{help}</p>));
			`,
		});
		expect(await run(directory, 'frag.tsx')).toMatchObject({ type: 'fragment' });
		expect(await run(directory, 'string.tsx')).toEqual({
			runtime: 'classic',
			type: 'p',
			children: ['add a @jsx pragma'],
		});
	});

	it('takes a leading pragma when the project names no runtime, and only a leading one', async () => {
		const directory = await project({
			...fakeRuntime('pragma-runtime'),
			'package.json': '{ "type": "module" }',
			'leading.tsx': `#!/usr/bin/env node\n// a header\n/** @jsxImportSource pragma-runtime */\n${app}`,
			'late.tsx': `${app}\n/** @jsxImportSource pragma-runtime */`,
		});
		expect(await run(directory, 'leading.tsx')).toMatchObject({ runtime: 'pragma-runtime' });
		expect(await run(directory, 'late.tsx')).toMatchObject({
			error: expect.stringContaining('JsxRuntimeError'),
		});
	});

	it("lets a file's pragma override the project", async () => {
		const directory = await project({
			...fakeRuntime('preact'),
			...fakeRuntime('pragma-runtime'),
			'package.json': '{ "type": "module", "dependencies": { "preact": "*" } }',
			'app.tsx': `/** @jsxImportSource pragma-runtime */\n${app}`,
		});
		expect(await run(directory, 'app.tsx')).toMatchObject({ runtime: 'pragma-runtime' });
	});

	it('says how to choose a runtime when the project names none, or more than one', async () => {
		const none = await project({ 'package.json': '{ "type": "module" }', 'app.tsx': app });
		const both = await project({
			'package.json': '{ "type": "module", "dependencies": { "preact": "*", "react": "*" } }',
			'app.tsx': app,
		});
		const solid = await project({
			'package.json': '{ "type": "module", "dependencies": { "solid-js": "*" } }',
			'app.tsx': app,
		});
		expect(await run(none, 'app.tsx')).toMatchObject({
			error: expect.stringContaining('no tsconfig.json or dependency names a JSX runtime'),
		});
		expect(await run(both, 'app.tsx')).toMatchObject({
			error: expect.stringContaining('depends on preact and react'),
		});
		expect(await run(solid, 'app.tsx')).toMatchObject({
			error: expect.stringContaining('solid-js JSX needs its own compiler'),
		});
	});
});
