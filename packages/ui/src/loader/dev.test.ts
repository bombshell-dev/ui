import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const devLoader = new URL('./dev.ts', import.meta.url).href;
const loader = new URL('../loader.ts', import.meta.url).href;
const dom = new URL('../dom.ts', import.meta.url).href;
const styleDocument = new URL('../css/style-document.ts', import.meta.url).href;

let directory: URL;

/**
 * An app that adopts `app.css`, rewrites the file (in place, or by renaming a new file over it as editors save),
 * and prints its paragraph's color before and after, giving up after a second.
 */
const app = (save: 'write' | 'rename'): string => `
	import sheet from './app.css' with { type: 'css' };
	import { rename, writeFile } from 'node:fs/promises';
	import { createHTMLDocument } from ${JSON.stringify(dom)};
	import { computedStyle } from ${JSON.stringify(styleDocument)};
	const document = createHTMLDocument();
	document.body.innerHTML = '<p>a</p>';
	document.adoptedStyleSheets = [sheet];
	const p = document.querySelector('p');
	const color = () => computedStyle(p).getPropertyValue('color');
	const before = color();
	const css = new URL('./app.css', import.meta.url);
	${
		save === 'write'
			? "await writeFile(css, 'p { color: blue }');"
			: "await writeFile(new URL('./app.css.tmp', import.meta.url), 'p { color: blue }'); await rename(new URL('./app.css.tmp', import.meta.url), css);"
	}
	const deadline = Date.now() + 1000;
	while (color() === before && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	console.log(JSON.stringify({ before, after: color(), same: document.adoptedStyleSheets[0] === sheet }));
`;

async function run(hook: string, save: 'write' | 'rename'): Promise<unknown> {
	await writeFile(new URL('app.css', directory), 'p { color: red }');
	const entry = new URL(`app-${save}.mjs`, directory);
	await writeFile(entry, app(save));
	const { stdout } = await promisify(execFile)(process.execPath, [
		'--no-warnings',
		'--import',
		hook,
		fileURLToPath(entry),
	]);
	return JSON.parse(stdout);
}

beforeAll(async () => {
	directory = pathToFileURL(`${await mkdtemp(`${tmpdir()}/loader-dev-`)}/`);
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

describe('loader/dev', () => {
	it('restyles adopting documents in place when a stylesheet file changes', async () => {
		expect(await run(devLoader, 'write')).toEqual({ before: 'red', after: 'blue', same: true });
	});

	it('follows a file that an editor replaces by renaming a new one over it', async () => {
		expect(await run(devLoader, 'rename')).toEqual({ before: 'red', after: 'blue', same: true });
	});

	it('leaves sheets alone without the dev loader', async () => {
		expect(await run(loader, 'write')).toEqual({ before: 'red', after: 'red', same: true });
	});
});
