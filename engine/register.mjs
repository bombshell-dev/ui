// Runs an app on ui's source and the merged engine (Node 24+): node --import ./engine/register.mjs app.ts
import { registerHooks } from 'node:module';

const sources = {
	'@bomb.sh/css': new URL('./build/host/index.ts', import.meta.url).href,
	'@clack/ui': new URL('../packages/ui/src/index.ts', import.meta.url).href,
};
registerHooks({
	resolve: (specifier, context, next) =>
		specifier in sources
			? { url: sources[specifier], shortCircuit: true }
			: next(specifier, context),
});
