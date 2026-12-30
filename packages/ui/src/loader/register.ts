import { registerHooks } from 'node:module';
import { cssModules, type CSSModulesOptions } from './css-modules.ts';

/** Registers the loader's hooks: CSS module scripts. */
export function register(options: CSSModulesOptions): void {
	registerHooks({ load: cssModules(options) });
}
