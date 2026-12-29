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

/** Thrown for an import attribute other than `type` on a CSS import, as Node throws for one on a JSON import. */
export class ImportAttributeError extends TypeError {
	override name = 'TypeError';
	readonly code = 'ERR_IMPORT_ATTRIBUTE_UNSUPPORTED';

	constructor({ key, value, url }: { key: string; value: string; url: string }) {
		super(`Import attribute "${key}" with value "${value}" is not supported in ${url}`);
	}
}

export interface CSSModulesOptions {
	/**
	 * The URL of a module that exports `CSSStyleSheet`, and `hotStyleSheet` when `hot` is set. The modules the
	 * hook writes import from it, so their sheets are the app's own class.
	 */
	runtime: string;
	/** Whether each sheet from a file follows the file's changes, through `hotStyleSheet`. */
	hot?: boolean;
}

/** A load hook for `type: 'css'` imports. */
export function cssModules({
	runtime,
	hot = false,
}: CSSModulesOptions): NonNullable<RegisterHooksOptions['load']> {
	const sheetModule = (url: string, text: string): string =>
		[
			`import { CSSStyleSheet${hot ? ', hotStyleSheet' : ''} } from ${JSON.stringify(runtime)};`,
			'const sheet = new CSSStyleSheet();',
			`sheet.replaceSync(${JSON.stringify(text)});`,
			...(hot && url.startsWith('file:') ? [`hotStyleSheet(sheet, ${JSON.stringify(url)});`] : []),
			'export default sheet;',
		].join('\n');

	return (url: string, context: LoadHookContext, nextLoad): LoadFnOutput => {
		if (context.importAttributes?.type !== 'css') {
			return nextLoad(url, context);
		}
		// Like Node's own `type: 'json'`, and the spec, which supports only `type`, any other attribute fails.
		const unsupported = Object.keys(context.importAttributes).find((key) => key !== 'type');
		if (unsupported !== undefined) {
			throw new ImportAttributeError({
				key: unsupported,
				value: context.importAttributes[unsupported]!,
				url,
			});
		}
		if (!isStyleSheet(url)) {
			// oxlint-disable-next-line bombshell-dev/no-generic-error -- browsers fail a module script's MIME check with a TypeError.
			throw new TypeError(`Failed to load module script: ${url} is not a stylesheet.`);
		}
		// Node's own loader rejects `type: 'css'`, so it reads the bytes as a module with no attributes.
		const { source } = nextLoad(url, { ...context, format: 'module', importAttributes: {} });
		const text = typeof source === 'string' ? source : decoder.decode(source);
		return { format: 'module', source: sheetModule(url, text), shortCircuit: true };
	};
}
