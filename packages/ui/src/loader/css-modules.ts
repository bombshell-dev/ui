/**
 * CSS module scripts (https://html.spec.whatwg.org/multipage/webappapis.html#css-module-script):
 * `import sheet from './app.css' with { type: 'css' }` gives a module whose only export is a constructed
 * `CSSStyleSheet` holding the file's text, and every import of one URL shares one sheet.
 *
 * @module
 */
import type { LoadFnOutput, LoadHookContext, RegisterHooksOptions } from 'node:module';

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

const decoder = new TextDecoder();

/**
 * A load hook for `type: 'css'` imports. `sheetClassURL` is the URL of a module that exports `CSSStyleSheet`:
 * the modules the hook writes import the class from it, so their sheets are the app's own class.
 */
export function cssModules(sheetClassURL: string): NonNullable<RegisterHooksOptions['load']> {
	const sheetModule = (text: string): string =>
		[
			`import { CSSStyleSheet } from ${JSON.stringify(sheetClassURL)};`,
			'const sheet = new CSSStyleSheet();',
			`sheet.replaceSync(${JSON.stringify(text)});`,
			'export default sheet;',
		].join('\n');

	return (url: string, context: LoadHookContext, nextLoad): LoadFnOutput => {
		if (context.importAttributes?.type !== 'css') {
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
	};
}
