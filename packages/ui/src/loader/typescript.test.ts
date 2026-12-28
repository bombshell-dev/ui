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
