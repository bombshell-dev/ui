import { readFile, realpath } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
	Namespace,
	parse,
	type Attribute,
	type ElementNamespace,
	type TreeSink,
} from '@bomb.sh/html/sink';

export interface SourceScript {
	file: string;
	code: string;
	lineOffset?: number;
	columnOffset?: number;
}

export interface SourceFile {
	html: string;
	scripts: SourceScript[];
	variants: string[];
	title?: string;
}

class UnsupportedSourceError extends Error {}

const origin = 'https://web-platform.test';
const harnessPath = 'resources/testharness.js';
const reporterPath = 'resources/testharnessreport.js';
const javascriptTypes = new Set([
	'application/ecmascript',
	'application/javascript',
	'application/x-ecmascript',
	'application/x-javascript',
	'text/ecmascript',
	'text/javascript',
	'text/javascript1.0',
	'text/javascript1.1',
	'text/javascript1.2',
	'text/javascript1.3',
	'text/javascript1.4',
	'text/javascript1.5',
	'text/jscript',
	'text/livescript',
	'text/x-ecmascript',
	'text/x-javascript',
]);

/** Extract static scripts without rewriting upstream code or fixture markup. */
export async function loadSource(file: string, sourceRoot: string): Promise<SourceFile> {
	const root = await realpath(sourceRoot);
	const filename = await checkedPath(file, root);
	const path = decodeURIComponent(
		pathToFileURL(filename).href.slice(checkoutURL(root).href.length),
	);
	if (/\.sub\.(?:html|js)$/.test(path)) {
		throw new UnsupportedSourceError(`Server-substituted WPT sources are not supported: ${path}`);
	}
	const code = await readFile(filename, 'utf8');
	const source = { path, root };
	const variants: string[] = [];
	if (path.endsWith('.any.js') || path.endsWith('.window.js')) {
		const scripts: SourceScript[] = [];
		let title: string | undefined;
		for (const [, key, value] of code.matchAll(
			/^\/\/[ \t]*META:[ \t]*(\w+)[ \t]*=[ \t]*(.*?)[ \t]*$/gm,
		)) {
			if (key === 'script') {
				const script = await loadHelper(value!, source);
				if (script) {
					scripts.push(script);
				}
			} else if (key === 'title') {
				title = value;
			} else if (key === 'variant') {
				variants.push(value!);
			} else if (key === 'global' && !value!.split(',').some((name) => name.trim() === 'window')) {
				throw new UnsupportedSourceError(
					`Only the window variant of JavaScript WPT files is supported: ${path}`,
				);
			}
		}
		scripts.push({ file: filename, code });
		return { html: '', scripts, variants: checkedVariants(variants, path), title };
	}
	if (!path.endsWith('.html')) {
		throw new UnsupportedSourceError(`Unsupported WPT source type: ${path}`);
	}
	const tree = new SourceTree();
	// Scripting is on, as in the browsers WPT targets: `noscript` content is text.
	const pending = [parse(code, { scripting: true, sink: tree })];
	const elements: SourceElement[] = [];
	let title: string | undefined;
	while (pending.length > 0) {
		const node = pending.pop()!;
		if (node.type === 'element') {
			if (node.name === 'script') {
				if (node.namespace !== Namespace.HTML) {
					throw new UnsupportedSourceError(`Non-HTML script elements are not supported: ${path}`);
				}
				elements.push(node);
			} else if (node.name === 'base' && node.attributes.some(({ name }) => name === 'href')) {
				throw new UnsupportedSourceError(`WPT fixtures with a base URL are not supported: ${path}`);
			} else if (node.name === 'title' && title === undefined) {
				title = textOf(node);
			} else if (
				node.name === 'meta' &&
				node.namespace === Namespace.HTML &&
				node.attributes.some(({ name, value }) => name === 'name' && value === 'variant')
			) {
				const content = node.attributes.find(({ name }) => name === 'content');
				if (content) {
					variants.push(content.value);
				}
			}
		}
		for (let index = node.children.length - 1; index >= 0; index--) {
			pending.push(node.children[index]!);
		}
	}
	elements.sort((a, b) => a.order - b.order);
	const locate = scriptLocator(code);
	const scripts: SourceScript[] = [];
	for (const element of elements) {
		const text = textOf(element);
		const location = locate(text);
		if (!location) {
			throw new UnsupportedSourceError(`Could not locate a script in its source: ${path}`);
		}
		const attributes = new Map(element.attributes.map(({ name, value }) => [name, value]));
		const type = attributes.get('type')?.trim().toLowerCase() ?? '';
		if (type === 'module' || attributes.has('async') || attributes.has('defer')) {
			throw new UnsupportedSourceError(
				`Module and asynchronous script loading are not supported: ${path}`,
			);
		}
		if (type && !javascriptTypes.has(type)) {
			continue;
		}
		const src = attributes.get('src');
		if (src !== undefined) {
			const script = await loadHelper(src, source);
			if (script) {
				scripts.push(script);
			}
		} else {
			scripts.push({ file: filename, code: text, ...location });
		}
	}
	return { html: code, scripts, variants: checkedVariants(variants, path), title };
}

/**
 * Finds each script in turn, in source order, for its line and column offsets: the parser reports no positions. Script
 * contents are raw text, which the parser changes only by normalizing newlines and replacing NULs, so each script's
 * text is in the normalized source after the one before it, between a `>` and `</script` or the end.
 */
function scriptLocator(
	code: string,
): (text: string) => { lineOffset: number; columnOffset: number } | undefined {
	const source = code.replace(/\r\n?/g, '\n').replaceAll('\0', '\uFFFD');
	let cursor = 0;
	return (text) => {
		const needle = `>${text}`;
		for (let at = source.indexOf(needle, cursor); at !== -1; at = source.indexOf(needle, at + 1)) {
			const start = at + 1;
			const end = start + text.length;
			if (end === source.length || source.slice(end, end + 8).toLowerCase() === '</script') {
				cursor = end;
				const lineStart = source.lastIndexOf('\n', at) + 1;
				const lineOffset = source.slice(0, lineStart).split('\n').length - 1;
				return { lineOffset, columnOffset: start - lineStart };
			}
		}
		return undefined;
	};
}

const textOf = (element: SourceElement): string =>
	element.children.map((child) => (child.type === 'text' ? child.data : '')).join('');

interface SourceElement {
	type: 'element';
	name: string;
	namespace: ElementNamespace;
	attributes: Attribute[];
	/** Creation order, which is source order. Tree order is not: foster parenting moves elements before a table. */
	order: number;
	children: SourceNode[];
}
type SourceNode =
	| SourceElement
	| { type: 'text'; data: string; children: SourceNode[] }
	| { type: 'other'; children: SourceNode[] };

/** Builds the tree with each element's creation order. Template contents stay detached, so their scripts never run. */
class SourceTree implements TreeSink<SourceNode> {
	#parents = new Map<SourceNode, SourceNode>();
	#order = 0;

	createRoot = other;
	createComment = other;
	createDoctype = other;
	createProcessingInstruction = other;
	templateContents = other;
	createElement(
		name: string,
		namespace: ElementNamespace,
		attributes: readonly Attribute[],
	): SourceNode {
		return {
			type: 'element',
			name,
			namespace,
			attributes: [...attributes],
			order: this.#order++,
			children: [],
		};
	}
	createText(data: string): SourceNode {
		return { type: 'text', data, children: [] };
	}
	insert(parent: SourceNode, child: SourceNode, ref: SourceNode | null): void {
		if (ref === null) parent.children.push(child);
		else parent.children.splice(parent.children.indexOf(ref), 0, child);
		this.#parents.set(child, parent);
	}
	remove(child: SourceNode): void {
		const parent = this.#parents.get(child);
		if (parent === undefined) return;
		parent.children.splice(parent.children.indexOf(child), 1);
		this.#parents.delete(child);
	}
	moveChildren(from: SourceNode, to: SourceNode): void {
		for (const child of from.children) {
			to.children.push(child);
			this.#parents.set(child, to);
		}
		from.children.length = 0;
	}
	appendText(text: SourceNode, data: string): void {
		if (text.type === 'text') text.data += data;
	}
	addAttributes(element: SourceNode, attributes: readonly Attribute[]): void {
		if (element.type === 'element') element.attributes.push(...attributes);
	}
	setQuirksMode(): void {}
}

function other(): SourceNode {
	return { type: 'other', children: [] };
}

function checkedVariants(variants: string[], path: string): string[] {
	for (const variant of variants) {
		if (
			variant !== '' &&
			(!/^[?#]/.test(variant) || variant.length === 1 || variant.startsWith('?#'))
		) {
			throw new UnsupportedSourceError(
				`Invalid WPT URL variant ${JSON.stringify(variant)}: ${path}`,
			);
		}
	}
	return variants.length === 0 ? [''] : variants;
}

async function loadHelper(
	src: string,
	{ path, root }: { path: string; root: string },
): Promise<SourceScript | null> {
	const url = new URL(src, `${origin}/${path}`);
	const helper = decodeURIComponent(url.pathname).slice(1);
	const substituted = helper.endsWith('.sub.js');
	if (
		url.origin !== origin ||
		(url.search && !substituted) ||
		helper.endsWith('.py') ||
		url.searchParams.has('pipe')
	) {
		throw new UnsupportedSourceError(
			`Only static helpers and GET-substituted scripts from the WPT checkout are supported: ${src}`,
		);
	}
	if (helper === harnessPath || helper === reporterPath) {
		return null;
	}
	const file = await checkedPath(
		fileURLToPath(new URL(url.pathname.slice(1), checkoutURL(root))),
		root,
	);
	let code = await readFile(file, 'utf8');
	if (substituted) {
		// WPT serves .sub.js with sub(none): query values are inserted without escaping.
		code = code.replace(/{{([^}]*)}}/g, (_, expression: string) => {
			const match = /^GET\[([^\]]*)\]$/.exec(expression);
			if (!match) {
				throw new UnsupportedSourceError(`Unsupported WPT substitution: {{${expression}}}`);
			}
			return url.searchParams.get(match[1]!) ?? '';
		});
	}
	return { file, code };
}

async function checkedPath(file: string, root: string): Promise<string> {
	const filename = await realpath(file);
	if (!pathToFileURL(filename).href.startsWith(checkoutURL(root).href)) {
		throw new UnsupportedSourceError(`WPT sources must be inside the source checkout: ${file}`);
	}
	return filename;
}

function checkoutURL(root: string): URL {
	return pathToFileURL(root.endsWith('/') ? root : `${root}/`);
}
