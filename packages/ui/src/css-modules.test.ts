import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const hook = new URL('./css-modules.ts', import.meta.url).href;
const styleSheet = new URL('./css/style-sheet.ts', import.meta.url).href;
const dom = new URL('./dom.ts', import.meta.url).href;
const styleDocument = new URL('./css/style-document.ts', import.meta.url).href;

let directory: URL;

/** Runs `source` as a module next to `app.css`, with the hook loaded first, and gives what it printed. */
async function run(source: string, { withHook = true } = {}): Promise<unknown> {
	const app = new URL(`app-${Math.random().toString(36).slice(2)}.mjs`, directory);
	await writeFile(app, source);
	const flags = withHook ? ['--import', hook] : [];
	const { stdout } = await promisify(execFile)(process.execPath, [
		'--no-warnings',
		...flags,
		fileURLToPath(app),
	]);
	return JSON.parse(stdout);
}

beforeAll(async () => {
	directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/css-modules-`)}/`);
	await writeFile(new URL('app.css', directory), '\uFEFFp { color: red }');
	await writeFile(new URL('app.js', directory), 'export default 1;');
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
});
