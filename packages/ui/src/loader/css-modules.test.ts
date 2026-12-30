import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const hook = new URL('../loader.ts', import.meta.url).href;
const styleSheet = new URL('../css/style-sheet.ts', import.meta.url).href;
const dom = new URL('../dom.ts', import.meta.url).href;
const styleDocument = new URL('../css/style-document.ts', import.meta.url).href;

let directory: URL;

/** Runs `source` as a module next to `app.css` (and the other files `beforeAll` writes), with the hook loaded first, and gives what it printed. */
async function run(source: string, { withHook = true } = {}): Promise<unknown> {
	const app = new URL(`app-${Math.random().toString(36).slice(2)}.mjs`, directory);
	await writeFile(app, source);
	const flags = withHook ? ['--import', hook] : [];
	try {
		const { stdout } = await promisify(execFile)(process.execPath, [
			'--no-warnings',
			...flags,
			fileURLToPath(app),
		]);
		return JSON.parse(stdout);
	} catch (error) {
		return { error: (error as { stderr: string }).stderr };
	}
}

beforeAll(async () => {
	directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/css-modules-`)}/`);
	await writeFile(new URL('app.css', directory), '\uFEFFp { color: red }');
	await writeFile(new URL('app.js', directory), 'export default 1;');
	await writeFile(new URL('UPPER.CSS', directory), 'p { color: green }');
	await writeFile(
		new URL('imports.css', directory),
		'@import "./app.css";\np { background-color: blue }',
	);
	await mkdir(new URL('node_modules/theme/', directory), { recursive: true });
	await writeFile(
		new URL('node_modules/theme/package.json', directory),
		JSON.stringify({ name: 'theme', exports: { './theme.css': './theme.css' } }),
	);
	await writeFile(new URL('node_modules/theme/theme.css', directory), 'p { color: purple }');
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

describe('CSS module scripts', () => {
	it("imports a .css file as a constructed sheet, its module's only export", async () => {
		const result = await run(`
			import sheet from './app.css' with { type: 'css' };
			import * as namespace from './app.css' with { type: 'css' };
			import { CSSStyleSheet } from ${JSON.stringify(styleSheet)};
			console.log(JSON.stringify({
				isSheet: sheet instanceof CSSStyleSheet,
				text: CSSStyleSheet.textOf(sheet),
				exports: Object.keys(namespace),
			}));
		`);
		expect(result).toEqual({ isSheet: true, text: 'p { color: red }', exports: ['default'] });
	});

	it('styles a document that adopts the imported sheet', async () => {
		const result = await run(`
			import sheet from './app.css' with { type: 'css' };
			import { createHTMLDocument } from ${JSON.stringify(dom)};
			import { computedStyle } from ${JSON.stringify(styleDocument)};
			const document = createHTMLDocument();
			document.body.innerHTML = '<p>a</p>';
			document.adoptedStyleSheets = [sheet];
			console.log(JSON.stringify(computedStyle(document.querySelector('p')).getPropertyValue('color')));
		`);
		expect(result).toBe('red');
	});

	it('gives every import of one URL the same sheet', async () => {
		const result = await run(`
			import sheet from './app.css' with { type: 'css' };
			const again = await import('./app.css', { with: { type: 'css' } });
			console.log(JSON.stringify(sheet === again.default));
		`);
		expect(result).toBe(true);
	});

	it('imports a text/css data: URL', async () => {
		const result = await run(`
			import { CSSStyleSheet } from ${JSON.stringify(styleSheet)};
			const { default: sheet } = await import('data:text/css,a{color:blue}', { with: { type: 'css' } });
			console.log(JSON.stringify(CSSStyleSheet.textOf(sheet)));
		`);
		expect(result).toBe('a{color:blue}');
	});

	it('refuses to import a script as CSS', async () => {
		const result = await run(`
			const errors = [];
			for (const url of ['./app.js', 'data:text/javascript,1']) {
				try {
					await import(url, { with: { type: 'css' } });
				} catch (error) {
					errors.push(error.name);
				}
			}
			console.log(JSON.stringify(errors));
		`);
		expect(result).toEqual(['TypeError', 'TypeError']);
	});

	it('leaves a CSS import without type: css to fail as it does without the hook', async () => {
		const source = `
			try {
				await import('./app.css');
			} catch (error) {
				console.log(JSON.stringify(error.code));
			}
		`;
		expect(await run(source)).toBe('ERR_UNKNOWN_FILE_EXTENSION');
		expect(await run(source, { withHook: false })).toBe('ERR_UNKNOWN_FILE_EXTENSION');
	});
	it('fails a static import of a script as CSS before the app runs', async () => {
		const result = await run(`
			import value from './app.js' with { type: 'css' };
			console.log(JSON.stringify(value));
		`);
		expect(result).toMatchObject({ error: expect.stringContaining('is not a stylesheet') });
	});

	it('imports base64 and charset data: URLs, an uppercase .CSS file, and a package stylesheet', async () => {
		const result = await run(`
			import { CSSStyleSheet } from ${JSON.stringify(styleSheet)};
			const urls = [
				'data:text/css;base64,' + Buffer.from('a{color:red}').toString('base64'),
				'data:text/css;charset=utf-8,a{color:red}',
				'./UPPER.CSS',
				'theme/theme.css',
			];
			const texts = [];
			for (const url of urls) {
				texts.push(CSSStyleSheet.textOf((await import(url, { with: { type: 'css' } })).default));
			}
			console.log(JSON.stringify(texts));
		`);
		expect(result).toEqual([
			'a{color:red}',
			'a{color:red}',
			'p { color: green }',
			'p { color: purple }',
		]);
	});

	it('refuses import attributes other than type, as for JSON', async () => {
		const result = await run(`
			try {
				await import('./app.css', { with: { type: 'css', media: 'print' } });
			} catch (error) {
				console.log(JSON.stringify([error.name, error.code]));
			}
		`);
		expect(result).toEqual(['TypeError', 'ERR_IMPORT_ATTRIBUTE_UNSUPPORTED']);
	});

	it("loads no @import, and keeps the sheet's other rules", async () => {
		const result = await run(`
			import sheet from './imports.css' with { type: 'css' };
			import { createHTMLDocument } from ${JSON.stringify(dom)};
			import { computedStyle } from ${JSON.stringify(styleDocument)};
			const document = createHTMLDocument();
			document.body.innerHTML = '<p>a</p>';
			document.adoptedStyleSheets = [sheet];
			const style = computedStyle(document.querySelector('p'));
			console.log(JSON.stringify([style.getPropertyValue('color'), style.getPropertyValue('background-color')]));
		`);
		// app.css would make it red.
		expect(result).toEqual(['canvastext', 'blue']);
	});
});
