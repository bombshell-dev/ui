import codspeedPlugin from '@codspeed/vitest-plugin';
import { createRequire } from 'node:module';
import { configDefaults, defineConfig } from 'vitest/config';

const toolsRequire = createRequire(import.meta.resolve('@bomb.sh/tools/package.json'));
const ansiSerializer = toolsRequire.resolve('vitest-ansi-serializer');

export default defineConfig({
	test: {
		exclude: [...configDefaults.exclude, 'dist/**'],
		projects: [
			{
				// Examples import `@clack/ui`; tests must share the module instance with packages/ui/src.
				resolve: {
					alias: { '@clack/ui': new URL('packages/ui/src/index.ts', import.meta.url).pathname },
				},
				test: {
					name: 'unit',
					exclude: [...configDefaults.exclude, 'dist/**', 'examples/{solid,solid2,svelte}/**'],
				},
			},
			{
				// Solid and Svelte resolve their server (SSR) builds under Node's default conditions.
				resolve: {
					alias: { '@clack/ui': new URL('packages/ui/src/index.ts', import.meta.url).pathname },
				},
				ssr: { resolve: { conditions: ['browser'], externalConditions: ['browser'] } },
				test: {
					name: 'unit-browser',
					include: ['examples/{solid,solid2,svelte}/**/*.test.ts'],
					execArgv: ['--conditions=browser'],
				},
			},
			{
				plugins: [codspeedPlugin()],
				test: {
					name: 'bench',
					benchmark: { enabled: true, include: ['**/*.bench.ts'] },
					experimental: { viteModuleRunner: false },
					// tty's wasm otherwise compiles lazily and tiers up mid-run; those native
					// allocations land on whichever bench triggers them (e.g. the first one)
					execArgv: ['--no-liftoff', '--no-wasm-lazy-compilation'],
				},
			},
		],
		// ensure we running only one test at a time
		maxWorkers: 1,
		isolate: false,
		testTimeout: 15_000,
		env: { FORCE_COLOR: '1' },
		snapshotSerializers: [ansiSerializer],
	},
});
