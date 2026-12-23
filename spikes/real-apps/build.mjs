// Bundles each app's unmodified browser entry into one ESM file the harness can import.
// Usage: node build.mjs <apps dir>   (see fetch.sh)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { apps } from './apps.mjs';

const root = resolve(process.argv[2] ?? new URL('./.apps', import.meta.url).pathname);
// esbuild lives with the fetched apps, not in the workspace.
const { build } = createRequire(join(root, 'tools/'))('esbuild');
const out = new URL('./.bundles/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

for (const app of apps) {
	const dir = join(root, app.dir);
	const css = [];
	await build({
		absWorkingDir: dir,
		entryPoints: [app.entry],
		bundle: true,
		format: 'esm',
		platform: 'browser',
		target: 'es2022',
		outfile: join(out, `${app.name}.js`),
		jsx: app.jsx.mode,
		jsxFactory: app.jsx.factory,
		jsxFragment: app.jsx.fragment,
		jsxImportSource: app.jsx.importSource,
		loader: { '.js': 'jsx', '.svg': 'dataurl', '.png': 'dataurl' },
		define: { 'process.env.NODE_ENV': '"development"' },
		logLevel: 'warning',
		plugins: [
			{
				// Keep stylesheets out of the bundle but record them: ui has no stylesheet support.
				name: 'css',
				setup(b) {
					b.onLoad({ filter: /\.css$/ }, async (args) => {
						css.push(args.path);
						return { contents: '', loader: 'js' };
					});
				},
			},
		],
	});
	writeFileSync(join(out, `${app.name}.css.json`), JSON.stringify(css, null, '\t'));
	console.log(`${app.name}: bundled (${css.length} stylesheets dropped)`);
}
