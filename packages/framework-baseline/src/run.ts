import { createRequire } from 'node:module';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

/**
 * Records one framework's DOM usage; prints `{ framework, module, version, members }` as JSON.
 * With a module, runs `drivers/<framework>-<module>.ts`: the scenario through one of the
 * profile's optional modules.
 */
const [framework, module] = process.argv.slice(2);
if (!framework) {
	process.stderr.write('usage: node src/run.ts <framework> [module]\n');
	process.exit(2);
}

// Record what ships: development builds add warning-only DOM reads.
process.env.NODE_ENV = 'production';
// Frameworks read the environment at module evaluation, so globals precede their import.
GlobalRegistrator.register({ url: 'http://localhost/' });
const { instrumentDocument, recorded } = await import('./recorder.ts');
instrumentDocument(document);
const { driver } = await import(`./drivers/${module ? `${framework}-${module}` : framework}.ts`);
const { runScenario } = await import('./scenario.ts');
await runScenario(driver, document);

/** npm package names that differ from the framework name. */
const packages: Record<string, string> = { solid: 'solid-js', ember: 'ember-source' };
const { version } = createRequire(import.meta.url)(
	`${packages[framework] ?? framework}/package.json`,
);
const members = Object.fromEntries([...recorded].toSorted(([a], [b]) => a.localeCompare(b)));
// Exit rather than unregister: framework schedulers may still fire against the window.
process.stdout.write(`${JSON.stringify({ framework, module, version, members })}\n`, () =>
	process.exit(0),
);
