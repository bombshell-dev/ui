import { registerHooks } from 'node:module';
import { cssModules, type CSSModulesOptions } from './css-modules.ts';
import { typescript } from './typescript.ts';

/** Registers the loader's hooks: CSS module scripts, then TypeScript, TSX and JSX. */
export function register(options: CSSModulesOptions): void {
	registerHooks({ load: cssModules(options) });
	registerHooks({ load: typescript });
}
