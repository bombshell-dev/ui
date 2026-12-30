import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';

const devLoader = new URL('./dev.ts', import.meta.url).href;
const loader = new URL('../loader.ts', import.meta.url).href;
const dom = new URL('../dom.ts', import.meta.url).href;
const styleDocument = new URL('../css/style-document.ts', import.meta.url).href;
const styleSheet = new URL('../css/style-sheet.ts', import.meta.url).href;

const directories: URL[] = [];

/** Code every app starts with: a document adopting `sheet`, its paragraph's color, and a way to wait. */
const prelude = `
	import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
	import { createHTMLDocument } from ${JSON.stringify(dom)};
	import { computedStyle } from ${JSON.stringify(styleDocument)};
	import { CSSStyleSheet } from ${JSON.stringify(styleSheet)};
	const documentWith = (sheet) => {
		const document = createHTMLDocument();
		document.body.innerHTML = '<p>a</p>';
		document.adoptedStyleSheets = [sheet];
		return document;
	};
	const color = (document) => computedStyle(document.querySelector('p')).getPropertyValue('color');
	/** Waits until check() holds, for up to five seconds, and says whether it did. */
	const until = async (check) => {
		const deadline = Date.now() + 5000;
		while (!check() && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, 10));
		}
		return check();
	};
	const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const here = (name) => new URL(name, import.meta.url);
`;

/**
 * Writes `files` into a new directory, runs `entry` there with `hook` (after the CommonJS `preload`, if any), and
 * gives what it printed.
 */
async function run(
	hook: string,
	{
		files,
		entry = 'app.mjs',
		preload,
	}: { files: Record<string, string>; entry?: string; preload?: string },
): Promise<unknown> {
	const directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/loader-dev-`)}/`);
	directories.push(directory);
	for (const [name, text] of Object.entries(files)) {
		await writeFile(new URL(name, directory), text);
	}
	const { stdout } = await promisify(execFile)(process.execPath, [
		'--no-warnings',
		...(preload ? ['--require', fileURLToPath(new URL(preload, directory))] : []),
		'--import',
		hook,
		fileURLToPath(new URL(entry, directory)),
	]);
	return JSON.parse(stdout);
}

afterAll(async () => {
	await Promise.all(
		directories.map((directory) => rm(directory, { recursive: true, force: true })),
	);
});

describe('loader/dev', () => {
	it('restyles every adopting document in place when a stylesheet file changes', async () => {
		const result = await run(devLoader, {
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': `
					import sheet from './app.css' with { type: 'css' };
					${prelude}
					const first = documentWith(sheet);
					const second = documentWith(sheet);
					const before = [color(first), color(second)];
					await writeFile(here('app.css'), 'p { color: blue }');
					await until(() => color(first) === 'blue' && color(second) === 'blue');
					console.log(JSON.stringify({ before, after: [color(first), color(second)], same: first.adoptedStyleSheets[0] === sheet }));
				`,
			},
		});
		expect(result).toEqual({ before: ['red', 'red'], after: ['blue', 'blue'], same: true });
	});

	it('follows a file that an editor renames a new one over, or deletes and writes again', async () => {
		const result = await run(devLoader, {
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': `
					import sheet from './app.css' with { type: 'css' };
					${prelude}
					const document = documentWith(sheet);
					await writeFile(here('app.css.tmp'), 'p { color: blue }');
					await rename(here('app.css.tmp'), here('app.css'));
					await until(() => color(document) === 'blue');
					const renamed = color(document);
					await rm(here('app.css'));
					await pause(50);
					await writeFile(here('app.css'), 'p { color: green }');
					await until(() => color(document) === 'green');
					console.log(JSON.stringify([renamed, color(document)]));
				`,
			},
		});
		expect(result).toEqual(['blue', 'green']);
	});

	it('reloads only the sheet whose file changed, and only when its text did', async () => {
		const result = await run(devLoader, {
			files: {
				'a.css': 'p { color: red }',
				'b.css': 'p { color: red }',
				'app.mjs': `
					${prelude}
					const texts = [];
					const replaceSync = CSSStyleSheet.prototype.replaceSync;
					CSSStyleSheet.prototype.replaceSync = function (text) {
						texts.push(text);
						return replaceSync.call(this, text);
					};
					const { default: a } = await import('./a.css', { with: { type: 'css' } });
					const { default: b } = await import('./b.css', { with: { type: 'css' } });
					await writeFile(here('a.css'), 'p { color: red }');
					await writeFile(here('b.css'), 'p { color: blue }');
					await until(() => CSSStyleSheet.textOf(b) === 'p { color: blue }');
					await pause(200);
					console.log(JSON.stringify({ texts, a: CSSStyleSheet.textOf(a) }));
				`,
			},
		});
		expect(result).toEqual({
			texts: ['p { color: red }', 'p { color: red }', 'p { color: blue }'],
			a: 'p { color: red }',
		});
	});

	it('warns about a reload that fails, and still takes the next change', async () => {
		const result = await run(devLoader, {
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': `
					${prelude}
					const warnings = [];
					process.on('warning', (warning) => warnings.push(warning.name));
					const replaceSync = CSSStyleSheet.prototype.replaceSync;
					CSSStyleSheet.prototype.replaceSync = function (text) {
						if (text.includes('fail')) throw new Error('fail');
						return replaceSync.call(this, text);
					};
					const { default: sheet } = await import('./app.css', { with: { type: 'css' } });
					const document = documentWith(sheet);
					await writeFile(here('app.css'), 'p { color: blue } /* fail */');
					await until(() => warnings.length > 0);
					await writeFile(here('app.css'), 'p { color: green }');
					await until(() => color(document) === 'green');
					console.log(JSON.stringify({ warnings: [...new Set(warnings)], color: color(document) }));
				`,
			},
		});
		expect(result).toEqual({ warnings: ['HotReloadWarning'], color: 'green' });
	});

	it('runs a TypeScript app that imports CSS, with both hooks', async () => {
		const result = await run(devLoader, {
			entry: 'app.ts',
			files: {
				'package.json': '{ "type": "module" }',
				'app.css': 'p { color: red }',
				'app.ts': `
					import sheet from './app.css' with { type: 'css' };
					${prelude}
					enum Color { Blue = 'blue' }
					const document = documentWith(sheet as CSSStyleSheet);
					await writeFile(here('app.css'), \`p { color: \${Color.Blue} }\`);
					console.log(JSON.stringify(await until(() => color(document) === Color.Blue)));
				`,
			},
		});
		expect(result).toBe(true);
	});

	it('warns and keeps the app running when a watch fails to start, or fails later', async () => {
		const app = `
			${prelude}
			const warnings = [];
			process.on('warning', (warning) => warnings.push(warning.name));
			const { default: sheet } = await import('./app.css', { with: { type: 'css' } });
			const document = documentWith(sheet);
			await until(() => warnings.length > 0);
			console.log(JSON.stringify({ warnings, color: color(document) }));
		`;
		const preload = (watch: string): string => `
			const fs = require('node:fs');
			const { EventEmitter } = require('node:events');
			const { syncBuiltinESMExports } = require('node:module');
			const enospc = () => Object.assign(new Error('ENOSPC: System limit for number of file watchers reached'), { code: 'ENOSPC' });
			fs.watch = ${watch};
			syncBuiltinESMExports();
		`;
		const throws = await run(devLoader, {
			preload: 'preload.cjs',
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': app,
				'preload.cjs': preload('() => { throw enospc(); }'),
			},
		});
		const fails = await run(devLoader, {
			preload: 'preload.cjs',
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': app,
				'preload.cjs': preload(`() => {
					const watcher = Object.assign(new EventEmitter(), { unref() {}, close() {} });
					setTimeout(() => watcher.emit('error', enospc()), 20);
					return watcher;
				}`),
			},
		});
		expect(throws).toEqual({ warnings: ['HotReloadWarning'], color: 'red' });
		expect(fails).toEqual({ warnings: ['HotReloadWarning'], color: 'red' });
	});

	it('leaves sheets alone without the dev loader', async () => {
		const result = await run(loader, {
			files: {
				'app.css': 'p { color: red }',
				'app.mjs': `
					import sheet from './app.css' with { type: 'css' };
					${prelude}
					const document = documentWith(sheet);
					await writeFile(here('app.css'), 'p { color: blue }');
					await pause(300);
					console.log(JSON.stringify(color(document)));
				`,
			},
		});
		expect(result).toBe('red');
	});
});
