/**
 * The loader, for development: `node --import @clack/ui/loader/dev app.tsx`. On top of what `@clack/ui/loader`
 * does, every CSS module imported from a file follows the file's changes, restyling the app in place.
 *
 * Use it instead of `node --watch` for styles: `--watch` restarts the app when a stylesheet changes too.
 *
 * @module
 */
import { CSSStyleSheet } from '../css/style-sheet.ts';
import { register } from './register.ts';
import { hotStyleSheet } from './hot.ts';

/** For the CSS modules the loader writes, which import these from this module's URL. */
export { CSSStyleSheet, hotStyleSheet };

register({ runtime: import.meta.url, hot: true });
