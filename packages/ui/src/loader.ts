/**
 * A Node loader for apps built on `@clack/ui`, loaded before the app with `node --import @clack/ui/loader app.tsx`.
 * It runs TypeScript and TSX (see `./loader/typescript.ts`), and imports CSS module scripts as a browser does:
 *
 * ```ts
 * import sheet from './app.css' with { type: 'css' };
 * document.adoptedStyleSheets = [sheet];
 * ```
 *
 * @module
 */
import { registerHooks } from 'node:module';
import { CSSStyleSheet } from './css/style-sheet.ts';
import { cssModules } from './loader/css-modules.ts';
import { typescript } from './loader/typescript.ts';

/** The sheet's class, for the CSS modules the loader writes, which import it from this module's URL. */
export { CSSStyleSheet };

registerHooks({ load: cssModules(import.meta.url) });
registerHooks({ load: typescript });
