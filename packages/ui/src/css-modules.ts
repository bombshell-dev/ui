/**
 * CSS module scripts for Node (https://html.spec.whatwg.org/multipage/webappapis.html#css-module-script).
 * Loaded before the app, with `node --import @clack/ui/css-modules app.js`, it lets
 *
 * ```js
 * import sheet from './app.css' with { type: 'css' };
 * document.adoptedStyleSheets = [sheet];
 * ```
 *
 * import a `CSSStyleSheet` as it does in a browser: the module's only export is a constructed sheet
 * holding the file's text, and every import of one URL shares one sheet.
 *
 * @module
 */
import { registerHooks, type LoadFnOutput, type LoadHookContext } from 'node:module';
import { CSSStyleSheet } from './css/style-sheet.ts';

/** The sheet's class, for the modules this hook writes, which import it from this module's URL. */
export { CSSStyleSheet };

/**
 * Whether `url` names a stylesheet, as a browser's MIME check would see it: a `.css` file, or a
 * `data:` URL of type `text/css`.
 */
function isStyleSheet(url: string): boolean {
	const { protocol, pathname } = new URL(url);
	if (protocol === 'data:') {
		return /^text\/css\s*(?:[;,]|$)/i.test(pathname);
	}
	return pathname.toLowerCase().endsWith('.css');
}

/** The source of a module whose default export is a sheet holding `text`. */
function sheetModule(text: string): string {
	return [
		`import { CSSStyleSheet } from ${JSON.stringify(import.meta.url)};`,
		'const sheet = new CSSStyleSheet();',
		`sheet.replaceSync(${JSON.stringify(text)});`,
		'export default sheet;',
	].join('\n');
}

const decoder = new TextDecoder();

registerHooks({
	load(url: string, context: LoadHookContext, nextLoad): LoadFnOutput {
		if (context.importAttributes.type !== 'css') {
			return nextLoad(url, context);
		}
		if (!isStyleSheet(url)) {
			// oxlint-disable-next-line bombshell-dev/no-generic-error -- browsers fail a module script's MIME check with a TypeError.
			throw new TypeError(`Failed to load module script: ${url} is not a stylesheet.`);
		}
		// Node's own loader rejects `type: 'css'`, so it reads the bytes as a module with no attributes.
		const { source } = nextLoad(url, { ...context, format: 'module', importAttributes: {} });
		const text = typeof source === 'string' ? source : decoder.decode(source);
		return { format: 'module', source: sheetModule(text), shortCircuit: true };
	},
});
