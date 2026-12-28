/**
 * A Node loader for apps built on `@clack/ui`, loaded before the app with `node --import @clack/ui/loader app.tsx`.
 * It runs TypeScript, TSX and JSX (see `./loader/typescript.ts`), and imports CSS module scripts as a browser does:
 *
 * ```ts
 * import sheet from './app.css' with { type: 'css' };
 * document.adoptedStyleSheets = [sheet];
 * ```
 *
 * `@clack/ui/loader/dev` also reloads stylesheets in place when their files change.
 *
 * @module
 */
import { CSSStyleSheet } from './css/style-sheet.ts';
import { register } from './loader/register.ts';

/** The sheet's class, for the CSS modules the loader writes, which import it from this module's URL. */
export { CSSStyleSheet };

register({ runtime: import.meta.url });
