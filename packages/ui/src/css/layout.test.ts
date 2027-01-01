import {
	close,
	createTerm,
	fit,
	fixed,
	grow,
	open,
	pack,
	percent,
	text,
	type Op,
} from '@bomb.sh/tty';
import { assert, describe, expect, it, vi } from 'vitest';
import {
	createHTMLDocument,
	type Element,
	type HTMLInputElement,
	type HTMLTemplateElement,
	type HTMLTextAreaElement,
} from '../dom.ts';
import { getUserAgentStates } from '../dom/element-state.ts';
import { setStyleEnvironment, setTerminalColors, type TerminalColor } from './style-document.ts';
import { asap } from '../terminal/frame-clock.ts';
import { Layout } from './layout.ts';
import { CSSStyleSheet } from './style-sheet.ts';
import { RenderApi } from '../terminal/render.ts';
import type { ColorValue } from './style.ts';

describe('Layout', () => {
	it('drops whitespace-only text between boxes, as a flex container does', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML = '\n\t<div>a</div> <div>b</div>\n';
		const texts = [...new Layout(root).layout()].filter(
			(op) =>
				JSON.stringify(op) === JSON.stringify(text(' ')) || JSON.stringify(op).includes('\\n'),
		);
		expect(texts).toEqual([]);
		expect([...new Layout(root).layout()]).toContainEqual(text('a'));
	});

	it('lays out only the first summary of a closed details, whatever display its content has', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML =
			'<details><summary>More</summary>loose<div style="display: flex">panel</div></details>';
		const texts = (): string[] =>
			[...new Layout(root).layout()].flatMap((op) =>
				JSON.stringify(op).includes('"text"') ? [JSON.stringify(op)] : [],
			);
		expect([...new Layout(root).layout()]).toContainEqual(text('More'));
		expect(texts().some((op) => op.includes('loose') || op.includes('panel'))).toBe(false);
		root.querySelector('details')!.setAttribute('open', '');
		expect([...new Layout(root).layout()]).toContainEqual(text('loose'));
		expect([...new Layout(root).layout()]).toContainEqual(text('panel'));
	});

	it('does not lay out elements with the hidden attribute', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML = '<div>shown</div><div hidden>gone</div><span hidden>gone too</span>';
		const ops = JSON.stringify([...new Layout(root).layout()]);
		expect(ops).toContain('shown');
		expect(ops).not.toContain('gone');
	});

	it('keeps a non-breaking space between boxes', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML = '<b>Name:</b>&nbsp;<i>Paul</i>';
		expect([...new Layout(root).layout()]).toContainEqual(text('\u00a0'));
	});

	it('replays unchanged subtrees without reading their children', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		const unchanged = document.createElement('document');
		const changed = document.createElement('document');
		const value = document.createTextNode('before');
		unchanged.appendChild(document.createTextNode('unchanged'));
		changed.appendChild(value);
		root.appendChild(unchanged);
		root.appendChild(changed);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const reference = await createTerm({ width: 80, height: 24 });
		const initial = [...layout.layout()];
		let result = term.render(initial);
		reference.render(initial);
		const children = vi.spyOn(unchanged.childNodes, Symbol.iterator);

		for (const data of ['after', 'again']) {
			value.data = data;
			const ops = [
				...layout.layout({ changes: new Set([value, changed, root]), info: result.info }),
			];
			expect(children).not.toHaveBeenCalled();
			expect(ops).toEqual([
				open('DOCUMENT: 0'),
				result.info.get('DOCUMENT: 1')!.replay,
				open('DOCUMENT: 2'),
				text(data),
				close(),
				close(),
			]);
			result = term.render(ops);
			const expected = reference.render([...layout.layout()]);
			expect(result.errors).toEqual([]);
			expect(result.output).toEqual(expected.output);
			for (const id of ['DOCUMENT: 0', 'DOCUMENT: 1', 'DOCUMENT: 2']) {
				expect(result.info.get(id)?.bounds).toEqual(expected.info.get(id)?.bounds);
			}
			children.mockClear();
		}
		children.mockRestore();
		const ops = [...layout.layout({ changes: new Set(), info: result.info })];
		expect(ops).toEqual([result.info.get('DOCUMENT: 0')!.replay]);
		expect(term.render(ops).errors).toEqual([]);
	});

	it('lays out content replaced by innerHTML and replays its untouched siblings', async () => {
		const controller = new AbortController();
		const render = new RenderApi({ signal: controller.signal, clock: asap() });
		const frames = render[Symbol.asyncIterator]();
		const document = createHTMLDocument((nodes) => render.request(nodes));
		const root = document.createElement('document');
		const kept = document.createElement('document');
		const host = document.createElement('document');
		kept.appendChild(document.createTextNode('kept'));
		host.innerHTML = '<document>old</document>';
		root.appendChild(kept);
		root.appendChild(host);
		document.body!.appendChild(root);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const reference = await createTerm({ width: 80, height: 24 });
		await frames.next();
		const initial = [...layout.layout()];
		let result = term.render(initial);
		reference.render(initial);

		for (const markup of [
			'<document>new <document>nested</document></document><document>sibling</document>',
			'<document>again</document>',
		]) {
			host.innerHTML = markup;
			const { value: changes } = await frames.next();
			assert(changes);
			const ops = [...layout.layout({ changes, info: result.info })];
			expect(ops).toContainEqual(result.info.get('DOCUMENT: 1')!.replay);
			result = term.render(ops);
			const expected = reference.render([...layout.layout()]);
			expect(result.errors).toEqual([]);
			expect(result.output).toEqual(expected.output);
		}
		controller.abort();
	});

	it('lays out a subtree edited in another document and moved back in the same frame', async () => {
		const controller = new AbortController();
		const render = new RenderApi({ signal: controller.signal, clock: asap() });
		const frames = render[Symbol.asyncIterator]();
		const document = createHTMLDocument((nodes) => render.request(nodes));
		const other = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const moved = document.createElement('document');
		const inner = document.createElement('document');
		const value = document.createTextNode('before');
		inner.appendChild(value);
		moved.appendChild(inner);
		root.appendChild(moved);
		document.body!.appendChild(root);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const reference = await createTerm({ width: 80, height: 24 });
		await frames.next();
		const initial = [...layout.layout()];
		const result = term.render(initial);
		reference.render(initial);

		other.body!.appendChild(moved);
		value.data = 'after';
		root.appendChild(moved);
		expect(moved.ownerDocument).toBe(document);
		const { value: changes } = await frames.next();
		assert(changes);
		const output = term.render([...layout.layout({ changes, info: result.info })]);
		const expected = reference.render([...layout.layout()]);
		expect(output.errors).toEqual([]);
		expect(output.output).toEqual(expected.output);
		controller.abort();
	});

	it('lays out clones of template contents inserted in the next frame', async () => {
		const controller = new AbortController();
		const render = new RenderApi({ signal: controller.signal, clock: asap() });
		const frames = render[Symbol.asyncIterator]();
		const document = createHTMLDocument((nodes) => render.request(nodes));
		const root = document.createElement('document');
		root.appendChild(document.createTextNode('start'));
		document.body!.appendChild(root);
		const template = document.createElement('template') as HTMLTemplateElement;
		template.innerHTML = '<document>row<document>nested</document></document>';
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const reference = await createTerm({ width: 80, height: 24 });
		await frames.next();
		const initial = [...layout.layout()];
		const result = term.render(initial);
		reference.render(initial);

		root.appendChild(template.content.firstChild!.cloneNode(true));
		root.appendChild(document.importNode(template.content, true));
		const { value: changes } = await frames.next();
		assert(changes);
		const output = term.render([...layout.layout({ changes, info: result.info })]);
		const expected = reference.render([...layout.layout()]);
		expect(output.errors).toEqual([]);
		expect(output.output).toEqual(expected.output);
		expect(output.output).not.toEqual(result.output);
		controller.abort();
	});

	it('lays out uncached elements and falls back when render info is missing', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const first = term.render([...layout.layout()]);
		const child = document.createElement('document');
		child.appendChild(document.createTextNode('new'));
		root.appendChild(child);
		const expected = [open('DOCUMENT: 0'), open('DOCUMENT: 1'), text('new'), close(), close()];

		expect([...layout.layout({ changes: new Set([root]), info: first.info })]).toEqual(expected);
		expect([...layout.layout({ changes: new Set(), info: { get: () => undefined } })]).toEqual(
			expected,
		);
	});

	it('replays unchanged subtrees that inherit a changed ancestor color', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		root.style.color = 'red';
		const inherited = document.createElement('document');
		inherited.style.borderStyle = 'solid';
		const span = document.createElement('span');
		span.appendChild(document.createTextNode('inherited'));
		inherited.appendChild(span);
		const explicit = document.createElement('document');
		explicit.style.color = 'lime';
		explicit.appendChild(document.createTextNode('explicit'));
		root.appendChild(inherited);
		root.appendChild(explicit);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const reference = await createTerm({ width: 80, height: 24 });
		const initial = [...layout.layout()];
		let result = term.render(initial);
		reference.render(initial);

		for (const color of ['transparent', 'blue'] as const) {
			root.style.color = color;
			const ops = [...layout.layout({ changes: new Set([root]), info: result.info })];
			expect(ops).toEqual([
				open('DOCUMENT: 0', { color }),
				result.info.get('DOCUMENT: 1')!.replay,
				result.info.get('DOCUMENT: 2')!.replay,
				close(),
			]);
			result = term.render(ops);
			const expected = reference.render([...layout.layout()]);
			expect(result.errors).toEqual([]);
			expect(result.output).toEqual(expected.output);
		}
	});

	it('reuses styles for unchanged elements and recomputes changed ones', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const child = document.createElement('document');
		child.style.paddingLeft = '2px';
		child.appendChild(document.createTextNode('content'));
		root.appendChild(child);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const result = term.render([...layout.layout()]);
		const values = vi.spyOn(child.style, 'cssText', 'get');
		const padded = (left: number) => [
			open('DOCUMENT: 0'),
			open('DOCUMENT: 1', { layout: { padding: { left } } }),
			text('content'),
			close(),
			close(),
		];

		// Without replay info the unchanged child is laid out again from its last style.
		expect([
			...layout.layout({ changes: new Set([root]), info: { get: () => undefined } }),
		]).toEqual(padded(2));
		expect(values).not.toHaveBeenCalled();

		child.style.paddingLeft = '4px';
		expect([...layout.layout({ changes: new Set([root, child]), info: result.info })]).toEqual(
			padded(4),
		);
	});

	it('keeps an element hidden by display: none when other elements change', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const hidden = document.createElement('document');
		const other = document.createElement('document');
		hidden.append('hidden');
		other.append('other');
		root.append(hidden, other);
		const layout = new Layout(root);
		Array.from(layout.layout());
		hidden.setAttribute('style', 'display: none');
		const texts = (ops: Op[]) => ops.flatMap((op) => ('content' in op ? [op.content] : []));
		expect(texts([...layout.layout({ changes: new Set([root, hidden]) })])).toEqual(['other']);
		other.style.paddingLeft = '1px';
		expect(texts([...layout.layout({ changes: new Set([root, other]) })])).toEqual(['other']);
	});

	it('lays out a style that changed under a display: none ancestor once the ancestor shows', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const parent = document.createElement('document');
		const child = document.createElement('document');
		child.setAttribute('style', 'padding-left: 1px');
		child.append('child');
		parent.append(child);
		root.append(parent);
		// Connected, so css tracks which styles changed.
		document.body!.append(root);
		const layout = new Layout(root);
		const padding = (ops: Op[]) =>
			ops.flatMap((op) =>
				'id' in op && op.id === 'DOCUMENT: 2' ? [op.layout?.padding?.left ?? 0] : [],
			);
		expect(padding([...layout.layout()])).toEqual([1]);

		parent.setAttribute('style', 'display: none');
		expect(padding([...layout.layout({ changes: new Set([parent]) })])).toEqual([]);
		// The child restyles while its parent is hidden, so this frame doesn't lay it out.
		child.setAttribute('style', 'padding-left: 3px');
		expect(padding([...layout.layout({ changes: new Set([root]) })])).toEqual([]);

		parent.removeAttribute('style');
		expect(padding([...layout.layout({ changes: new Set([parent]) })])).toEqual([3]);
	});

	it('rebuilds elements when switching between flex and inline display', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const child = document.createElement('document');
		child.appendChild(document.createTextNode('content'));
		root.appendChild(child);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const flex = [open('DOCUMENT: 0'), open('DOCUMENT: 1'), text('content'), close(), close()];
		let result = term.render([...layout.layout()]);

		child.style.display = 'inline';
		let ops = [...layout.layout({ changes: new Set([root, child]), info: result.info })];
		expect(ops).toEqual([open('DOCUMENT: 0'), text('content'), close()]);
		result = term.render(ops);
		expect(result.errors).toEqual([]);
		expect(result.info.get('DOCUMENT: 1')).toBeUndefined();

		child.style.display = 'flex';
		ops = [...layout.layout({ changes: new Set([root, child]), info: result.info })];
		expect(ops).toEqual(flex);
		expect(term.render(ops).errors).toEqual([]);
	});

	it('finds the box beneath an element removed since the last frame', async () => {
		const document = createHTMLDocument(() => {});
		const outer = document.createElement('div');
		const inner = document.createElement('div');
		inner.append('text');
		outer.append(inner);
		document.body!.append(outer);
		const layout = new Layout(document.body!);
		const term = await createTerm({ width: 8, height: 1 });
		const { info } = term.render([...layout.layout()]);
		expect(layout.elementFromPoint(0, 0, info)).toBe(inner);

		inner.remove();
		expect(layout.elementFromPoint(0, 0, info)).toBe(outer);
	});

	it('groups adjacent text around nested and empty elements and keeps IDs stable', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		const child = document.createElement('document');
		const empty = document.createElement('document');
		root.appendChild(document.createTextNode('before'));
		root.appendChild(document.createTextNode(' child'));
		root.appendChild(child);
		child.appendChild(document.createTextNode('inside'));
		root.appendChild(document.createTextNode('after'));
		root.appendChild(empty);
		const layout = new Layout(root);
		const expected = [
			open('DOCUMENT: 0'),
			text('before child'),
			open('DOCUMENT: 1'),
			text('inside'),
			close(),
			text('after'),
			open('DOCUMENT: 2'),
			close(),
			close(),
		];

		expect([...layout.layout()]).toEqual(expected);
		expect([...layout.layout()]).toEqual(expected);
	});

	it('lays out a deeply nested tree without recursive traversal', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		const depth = 20_000;
		let current = root;
		for (let i = 1; i < depth; i++) {
			const child = document.createElement('document');
			current.appendChild(child);
			current = child;
		}
		current.appendChild(document.createTextNode('leaf'));
		const iterator = new Layout(root).layout();
		for (let i = 0; i < depth; i++) {
			expect(iterator.next().value).toEqual(open(`DOCUMENT: ${i}`));
		}
		expect(iterator.next().value).toEqual(text('leaf'));
		for (let i = 0; i < depth; i++) {
			expect(iterator.next().value).toEqual(close());
		}
		expect(iterator.next().done).toBe(true);

		root.style.display = 'inline';
		expect([...new Layout(root).layout()]).toEqual([text('leaf')]);
	});

	it('closes active elements when iteration is returned early', () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		document.body!.appendChild(root);
		const child = document.createElement('document');
		root.appendChild(child);
		child.appendChild(document.createTextNode('inside'));
		const iterator = new Layout(root).layout();
		iterator.next();
		iterator.next();
		iterator.next();

		expect(iterator.return!()).toEqual({ value: close(), done: false });
		expect(iterator.next()).toEqual({ value: close(), done: false });
		expect(iterator.next().done).toBe(true);
	});
});
describe('sparse layout options', () => {
	it('omits default layout options and saves the whole packed layout block', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		// Explicit defaults have the same packing requirements as undeclared defaults.
		body.style.display = 'flex';
		body.style.flexDirection = 'row';
		body.style.gap = '0px';
		body.style.paddingLeft = '0px';
		body.style.borderColor = 'blue';
		const ops = [...new Layout(body).layout()];
		const id = rootId(ops);
		const dense = [
			open(id, {
				layout: {
					direction: 'ltr',
					gap: 0,
					padding: { top: 0, right: 0, bottom: 0, left: 0 },
				},
			}),
			close(),
		];
		expect(ops).toEqual([open(id), close()]);
		expect(packed(dense).byteLength - packed(ops).byteLength).toBe(36);
	});

	it('packs nondefault layout and border options identically to explicit zero sides', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.flexDirection = 'column';
		body.style.gap = '2px';
		body.style.paddingLeft = '2px';
		body.style.borderStyle = 'solid';
		body.style.borderColor = 'blue';
		body.style.borderTopWidth = '0px';
		body.style.borderRightWidth = '0px';
		body.style.borderBottomWidth = '0px';
		const ops = [...new Layout(body).layout()];
		const id = rootId(ops);
		expect(ops).toEqual([
			open(id, {
				layout: { direction: 'ttb', gap: 2, padding: { left: 2 } },
				border: { color: 'blue', left: 1 },
			}),
			close(),
		]);
		expect(packed(ops)).toEqual(
			packed([
				open(id, {
					layout: { direction: 'ttb', gap: 2, padding: { top: 0, right: 0, bottom: 0, left: 2 } },
					border: { color: 'blue', top: 0, right: 0, bottom: 0, left: 1 },
				}),
				close(),
			]),
		);
	});

	it('passes thin border sides to tty with their style', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<div style="border-style: dashed; border-color: white; border-top-width: 0px; border-right-width: 0px; border-left-width: 0px; border-bottom-width: thin">a</div><div style="border-style: solid; border-left-width: thin; border-bottom-width: thin; border-top-width: thin; border-right-width: medium">b</div>';
		const opened = [...new Layout(body).layout()].filter((op) => 'id' in op).slice(1);
		expect(opened[0]).toMatchObject({
			border: { color: 'white', bottom: { width: 'thin', style: 'dashed' } },
		});
		expect(opened[1]).toMatchObject({
			border: { top: 'thin', right: 1, bottom: 'thin', left: 'thin' },
		});
	});

	it('leaves text color to inheritance from the containing element', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		const span = document.createElement('span');
		span.appendChild(document.createTextNode('inline'));
		body.appendChild(document.createTextNode('direct'));
		body.appendChild(span);
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		const id = rootId(ops);
		expect(ops).toEqual([open(id), text('direct'), text('inline'), close()]);
		body.style.color = 'transparent';
		expect([...layout.layout()]).toEqual([
			open(id, { color: 'transparent' }),
			text('direct'),
			text('inline'),
			close(),
		]);
	});

	it('passes terminal system colors to TTY as keywords', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.color = '-ansi-cyan';
		body.style.borderStyle = 'solid';
		body.style.borderColor = 'canvastext';
		const ops = [...new Layout(body).layout()];
		expect(ops).toEqual([
			open(rootId(ops), {
				color: '-ansi-cyan',
				border: { color: 'canvastext', top: 1, right: 1, bottom: 1, left: 1 },
			}),
			close(),
		]);
	});

	it.each(['transparent', 'rgba(255, 0, 0, 0)', '#0000', 'hsl(0 100% 50% / 0)'] as const)(
		'paints nothing for the fully transparent background %s',
		(color) => {
			const document = createHTMLDocument(() => {});
			const body = document.body!;
			body.innerHTML = '<div>box</div><span>inline</span>';
			for (const child of body.children) {
				child.style.backgroundColor = color;
			}
			const ops = [...new Layout(body).layout()];
			expect(ops.filter((op) => 'bg' in op)).toEqual([]);
		},
	);

	it('paints background-color on containers and inline text and omits transparent', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		const span = document.createElement('span');
		span.appendChild(document.createTextNode('inline'));
		body.appendChild(span);
		const layout = new Layout(body);
		const id = rootId([...layout.layout()]);

		body.style.backgroundColor = '-ansi-bright-black';
		span.style.backgroundColor = 'blue';
		expect([...layout.layout()]).toEqual([
			open(id, { bg: '-ansi-bright-black' }),
			text('inline', { bg: 'blue' }),
			close(),
		]);

		body.style.backgroundColor = 'Transparent' as ColorValue;
		span.style.backgroundColor = '';
		expect([...layout.layout()]).toEqual([open(id), text('inline'), close()]);
	});

	// @bomb.sh/css 0.2 ignores @namespace, so the UA sheet's span rule matches spans in every namespace.
	it.fails('applies the user-agent span rule only in the HTML namespace', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		const foreign = document.createElementNS('urn:test', 'span');
		foreign.appendChild(document.createTextNode('foreign'));
		body.appendChild(foreign);
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		expect(ops).toEqual([
			open(rootId(ops)),
			open(expect.any(String)),
			text('foreign'),
			close(),
			close(),
		]);
	});
});

describe('cursor', () => {
	it('passes cursor to the container and leaves auto to the ancestors', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.cursor = 'auto';
		const child = document.createElement('div');
		body.appendChild(child);
		child.style.cursor = 'grab';
		const ops = [...new Layout(body).layout()];
		expect(ops).toEqual([
			open(rootId(ops)),
			open(expect.any(String), { cursor: 'grab' }),
			close(),
			close(),
		]);
	});

	it('ignores unknown cursor keywords and maps keywords TTY lacks to the closest shape', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.cssText = 'cursor: col-resize; cursor: hand';
		expect(body.style.cursor).toBe('col-resize');
		const ops = [...new Layout(body).layout()];
		expect(ops).toEqual([open(rootId(ops), { cursor: 'ew-resize' }), close()]);
	});

	it('gives links and clickable form controls a pointer and disabled controls not-allowed', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<a href="/">link</a><a>anchor</a><button>go</button><input type="CHECKBOX"><input type="text"><select disabled></select>';
		const ops = [...new Layout(body).layout()];
		const cursors = ops.flatMap((op) =>
			'id' in op && op !== ops[0] && /^[A-Z]+: \d+$/.test(op.id) ? [op.cursor] : [],
		);
		expect(cursors).toEqual(['pointer', undefined, 'pointer', 'pointer', 'text', 'not-allowed']);
	});

	it('gives text fields a text cursor', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input><input type="Search"><input type="bogus"><textarea></textarea><input type="range"><input type="date"><input type="text" disabled><textarea disabled></textarea>';
		const ops = [...new Layout(body).layout()];
		// Only the fields' own boxes: painted fields can open boxes of their own inside.
		const cursors = ops.flatMap((op) =>
			'id' in op && /^(?:INPUT|TEXTAREA): \d+$/.test(op.id) ? [op.cursor] : [],
		);
		expect(cursors).toEqual([
			'text',
			'text',
			'text',
			'text',
			undefined,
			undefined,
			'not-allowed',
			'not-allowed',
		]);
	});

	it('paints buttons as a row filled with the accent with a cell of padding on each side', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<button>go</button>';
		const ops = [...new Layout(body).layout()];
		const button = ops[1];
		assert(button && 'id' in button);
		expect(ops.slice(1)).toEqual([
			open(button.id, {
				bg: '-ansi-cyan',
				color: '-ansi-black',
				cursor: 'pointer',
				layout: { padding: { left: 1, right: 1 } },
			}),
			text('go'),
			close(),
			close(),
		]);
	});

	it('paints submit, reset and button inputs as buttons labelled with their value', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input type="submit"><input type="RESET"><input type="button" value="go"><input type="button"><input type="submit" disabled>';
		const ops = [...new Layout(body).layout()];
		const boxes = ops.filter((op) => 'id' in op && /^INPUT: \d+$/.test(op.id));
		const button = (width: number): object => ({
			bg: '-ansi-cyan',
			color: '-ansi-black',
			cursor: 'pointer',
			layout: { width: fixed(width + 2), height: fixed(1), padding: { left: 1, right: 1 } },
		});
		expect(boxes).toMatchObject([
			button(6),
			button(5),
			button(2),
			button(0),
			{ bg: '-ansi-bright-black', cursor: 'not-allowed' },
		]);
		expect(ops.filter((op) => 'content' in op)).toEqual([
			text('Submit', { wrap: 2 }),
			text('Reset', { wrap: 2 }),
			text('go', { wrap: 2 }),
			text('Submit', { wrap: 2 }),
		]);
	});

	it('paints disabled buttons without the accent', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<button disabled>go</button>';
		const [, button] = [...new Layout(body).layout()];
		expect(button).toMatchObject({ bg: '-ansi-bright-black', cursor: 'not-allowed' });
	});

	it('paints text fields as a padded, filled row sized by the size attribute, clipping the value', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input><input size="4" value="hello"><input type="password" value="pass" size="0">';
		const ops = [...new Layout(body).layout()];
		const ids = ops
			.slice(1)
			.flatMap((op) => ('id' in op && !op.id.endsWith(' content') ? [op.id] : []));
		const field = (width: number): Parameters<typeof open>[1] => ({
			bg: '-ansi-bright-black',
			color: '-ansi-black',
			cursor: 'text',
			layout: { width: fixed(width + 2), height: fixed(1), padding: { left: 1, right: 1 } },
		});
		// The value clips to the content box, so it stops at the padding.
		const content = (id: string): Op =>
			open(`${id} content`, {
				layout: { width: grow(), height: grow() },
				clip: { horizontal: true, vertical: true, offset: { x: 0, y: 0 } },
			});
		expect(ops.slice(1)).toEqual([
			open(ids[0]!, field(20)),
			content(ids[0]!),
			close(),
			close(),
			open(ids[1]!, field(4)),
			content(ids[1]!),
			text('hello', { wrap: 2 }),
			close(),
			close(),
			open(ids[2]!, field(20)),
			content(ids[2]!),
			text('••••', { wrap: 2 }),
			close(),
			close(),
			close(),
		]);
	});

	it('paints a text field’s value with its own font-weight and text-decoration, not its ancestors’', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<div style="text-decoration: line-through; font-weight: bold"><input value="a" style="font-weight: bold; text-decoration: underline"><input value="b"></div>';
		const content = [...new Layout(body).layout()].filter((op) => 'content' in op);
		expect(content).toEqual([
			text('a', { wrap: 2, attrs: 0x01, underline: 'solid' }),
			text('b', { wrap: 2 }),
		]);
	});

	it('adds padding and borders to a text field’s default size and skips hidden inputs', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input type="hidden" value="secret"><input size="4" style="padding-left: 1px; border-style: solid">';
		const ops = [...new Layout(body).layout()];
		const field = ops[1];
		assert(field && 'id' in field);
		expect(ops).toHaveLength(6);
		expect(field.layout).toMatchObject({ width: fixed(8), height: fixed(3) });
	});

	it('lets CSS width and height override a text field’s default size', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input size="4" style="width: 10px; height: 2px">';
		const field = [...new Layout(body).layout()][1];
		assert(field && 'id' in field);
		expect(field.layout).toMatchObject({ width: fixed(10), height: fixed(2) });
	});

	it('repaints a text field when its value changes', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input>';
		const input = body.firstChild as HTMLInputElement;
		const layout = new Layout(body);
		expect([...layout.layout()].filter((op) => 'content' in op)).toEqual([]);
		input.value = 'typed';
		expect([...layout.layout()].filter((op) => 'content' in op)).toEqual([
			text('typed', { wrap: 2 }),
		]);
	});

	it('paints text areas as a cols by rows box that wraps its text, with a resize handle', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<textarea>hello</textarea><textarea cols="8" rows="0"></textarea>';
		const ops = [...new Layout(body).layout()];
		const ids = ops
			.slice(1)
			.flatMap((op) => ('id' in op && /^TEXTAREA: \d+$/.test(op.id) ? [op.id] : []));
		const box = (width: number): Parameters<typeof open>[1] => ({
			bg: '-ansi-bright-black',
			color: '-ansi-black',
			cursor: 'text',
			layout: { width: fixed(width + 2), height: fixed(2), padding: { left: 1, right: 1 } },
			clip: { horizontal: true },
		});
		// The text wraps at the content box, so it clips only what overflows downward.
		const content = (id: string): Op =>
			open(`${id} content`, {
				layout: { width: percent(1), height: grow() },
				clip: { vertical: true },
			});
		const handle = (id: string): Op[] => [
			open(`${id} corner`, {
				floating: {
					attachTo: 'parent',
					attachPoints: { element: 'right-bottom', parent: 'right-bottom' },
					pointerCaptureMode: 'passthrough',
				},
			}),
			text('◢'),
			close(),
		];
		expect(ops.slice(1)).toEqual([
			open(ids[0]!, box(20)),
			content(ids[0]!),
			text('hello'),
			close(),
			...handle(ids[0]!),
			close(),
			open(ids[1]!, box(8)),
			content(ids[1]!),
			close(),
			...handle(ids[1]!),
			close(),
			close(),
		]);
	});

	it('paints a text area’s value once it is set', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<textarea>default</textarea>';
		const textarea = body.firstChild as HTMLTextAreaElement;
		const layout = new Layout(body);
		textarea.value = 'edited\r\nvalue';
		expect([...layout.layout()].filter((op) => 'content' in op)).toEqual([
			text('edited\nvalue'),
			text('◢'),
		]);
	});

	it('paints a dimmed placeholder in empty text fields and text areas', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input placeholder="type\nhere"><textarea placeholder="line\r\nbreak"></textarea>';
		const input = body.firstChild as HTMLInputElement;
		const layout = new Layout(body);
		const content = (): Op[] => [...layout.layout()].filter((op) => 'content' in op);
		expect(content()).toEqual([
			text('typehere', { wrap: 2, attrs: 0x02 }),
			text('line\nbreak', { attrs: 0x02 }),
			text('◢'),
		]);
		input.value = 'typed';
		expect(content()[0]).toEqual(text('typed', { wrap: 2 }));
	});

	it('places the caret in a focused text field at the selection’s focus end', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input value="a😀bc"><input placeholder="hint"><input>';
		const [field, hinted, empty] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const content = (): Op[] => [...layout.layout()].filter((op) => 'content' in op);
		expect(content()).toEqual([text('a😀bc', { wrap: 2 }), text('hint', { wrap: 2, attrs: 0x02 })]);

		field!.focus();
		field!.setSelectionRange(1, 3);
		expect(content()[0]).toEqual(text('a😀bc', { wrap: 2, caret: 2 }));
		field!.setSelectionRange(1, 3, 'backward');
		expect(content()[0]).toEqual(text('a😀bc', { wrap: 2, caret: 1 }));

		hinted!.focus();
		expect(content()).toEqual([
			text('a😀bc', { wrap: 2 }),
			text('hint', { wrap: 2, attrs: 0x02, caret: 0 }),
		]);
		empty!.focus();
		expect(content()).toEqual([
			text('a😀bc', { wrap: 2 }),
			text('hint', { wrap: 2, attrs: 0x02 }),
			text('', { caret: 0 }),
		]);
	});

	it('lightens opaque filled controls on hover and focus', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input><input type="checkbox">';
		const [field, checkbox] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const changes = new Set([body, field!, checkbox!]);
		const opened = (): Op[] =>
			[...layout.layout({ changes })]
				.filter((op) => 'id' in op && !op.id.endsWith(' content'))
				.slice(1);

		getUserAgentStates(field!).add('hover');
		getUserAgentStates(checkbox!).add('hover');
		expect(opened()[0]).toMatchObject({ bg: '-ansi-white', color: '-ansi-black' });
		expect(opened()[1]).not.toHaveProperty('color');

		field!.focus();
		expect(opened()[0]).toMatchObject({ bg: '-ansi-bright-white', color: '-ansi-black' });
	});

	it('lays translucent state layers on filled controls where the terminal can blend them', () => {
		const document = createHTMLDocument(() => {});
		setTerminalColors(document, {
			background: { r: 0x1e, g: 0x1e, b: 0x2e },
			foreground: { r: 0xcd, g: 0xd6, b: 0xf4 },
		});
		setStyleEnvironment(document, { colorScheme: 'dark' });
		const body = document.body!;
		body.innerHTML = '<input><select><option>a</option></select><input disabled>';
		const [field, select, disabled] = body.children as unknown as Element[];
		const layout = new Layout(body);
		const changes = new Set([body, field!, select!, disabled!]);
		const opened = (): Op[] =>
			[...layout.layout({ changes })].filter(
				(op) => 'id' in op && /^(INPUT|SELECT): \d+$/.test(op.id),
			);
		const layer = (alpha: number, channel = 255): { bg: string } => ({
			bg: `rgba(${channel}, ${channel}, ${channel}, ${alpha})`,
		});

		expect(opened()).toMatchObject([layer(0.08), layer(0.08), layer(0.08)]);
		expect(opened()[2]).toMatchObject({ color: 'rgb(205 214 244 / 0.4)' });
		getUserAgentStates(field!).add('hover');
		getUserAgentStates(disabled!).add('hover');
		expect(opened()[0]).toEqual(expect.objectContaining(layer(0.16)));
		expect(opened()[0]).not.toHaveProperty('color');
		expect(opened()[2]).toMatchObject(layer(0.08));
		(field as HTMLInputElement).focus();
		expect(opened()[0]).toMatchObject(layer(0.2));
		expect(opened()[0]).not.toHaveProperty('color');

		setStyleEnvironment(document, { colorScheme: 'light' });
		expect(opened()).toMatchObject([layer(0.2, 0), layer(0.08, 0), layer(0.08, 0)]);
		getUserAgentStates(select!).add('hover');
		expect(opened()[1]).toMatchObject(layer(0.16, 0));
		(select as HTMLInputElement).focus();
		expect(opened()[1]).toMatchObject(layer(0.2, 0));

		setTerminalColors(document, {});
		expect(opened()).toMatchObject([
			{ bg: '-ansi-white', color: '-ansi-black' },
			{ bg: '-ansi-bright-white', color: '-ansi-black' },
			{ bg: '-ansi-bright-black', color: '-ansi-white' },
		]);
	});

	it("mixes a button's accent away from the background on hover, and fills it with white only while focus is indicated", () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<button>a</button><input type="submit" disabled><button style="accent-color: rgb(200 160 0)">b</button>';
		const [button, submit, yellow] = body.children as unknown as Element[];
		const layout = new Layout(body);
		const changes = new Set([body, button!, submit!, yellow!]);
		const opened = (): Op[] =>
			[...layout.layout({ changes })].filter(
				(op) => 'id' in op && /^(BUTTON|INPUT): \d+$/.test(op.id),
			);
		getUserAgentStates(button!).add('hover');
		getUserAgentStates(submit!).add('hover');
		getUserAgentStates(yellow!).add('hover');
		// The accent mixed 70% with black, away from the default light scheme's background: xterm's cyan is 0 205 205.
		expect(opened()).toMatchObject([
			{ bg: 'rgb(0 144 144 / 1)', color: '-ansi-black' },
			{ bg: '-ansi-bright-black' },
			{ bg: 'rgb(140 112 0 / 1)', color: 'rgb(0, 0, 0)' },
		]);

		(button as HTMLInputElement).focus();
		expect(opened()[0]).toMatchObject({ bg: '-ansi-white', color: '-ansi-black' });
		getUserAgentStates(button!).delete('focus-visible');
		expect(opened()[0]).toMatchObject({ bg: 'rgb(0 144 144 / 1)', color: '-ansi-black' });
	});

	it("draws accent text, focus and disabled controls in the terminal's own colors once it reports its background", () => {
		const document = createHTMLDocument(() => {});
		setTerminalColors(document, {
			background: { r: 0x1e, g: 0x1e, b: 0x2e },
			foreground: { r: 0xcd, g: 0xd6, b: 0xf4 },
		});
		setStyleEnvironment(document, { colorScheme: 'dark' });
		const body = document.body!;
		body.innerHTML =
			'<button>a</button><button disabled>b</button><input type="checkbox" checked><kbd>K</kbd>';
		const [button, disabled, checkbox, kbd] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const changes = new Set([body, button!, disabled!, checkbox!, kbd!]);
		const ops = (): Op[] => [...layout.layout({ changes })];
		const opened = (): Op[] =>
			ops().filter((op) => 'id' in op && /^(BUTTON|INPUT|KBD): \d+$/.test(op.id));

		// Text on the accent is the background, which a theme's palette is picked to read on.
		expect(opened()[0]).toMatchObject({ bg: '-ansi-cyan', color: 'rgb(30, 30, 46)' });
		expect(opened()[1]).toMatchObject({
			bg: 'rgba(255, 255, 255, 0.08)',
			color: 'rgb(205 214 244 / 0.4)',
		});
		expect(opened()[3]).toMatchObject({ bg: 'rgba(255, 255, 255, 0.12)' });
		expect(opened()[3]).not.toHaveProperty('color');

		button!.focus();
		expect(opened()[0]).toMatchObject({ bg: 'rgb(205, 214, 244)', color: 'canvas' });
		checkbox!.focus();
		expect(opened()[2]).toMatchObject({ bg: 'rgb(205, 214, 244)', color: 'canvas' });
		// The mark takes the box's own color, so it draws in the background's color too.
		expect(ops()).toContainEqual(text('■'));

		// Until it reports one again, they fall back to the palette.
		setTerminalColors(document, {});
		expect(opened()[2]).toMatchObject({ bg: '-ansi-white', color: '-ansi-black' });
		expect(opened()[0]).toMatchObject({ color: '-ansi-black' });
		expect(opened()[3]).toMatchObject({ bg: 'rgb(68, 68, 68)', color: 'rgb(238, 238, 238)' });
	});

	it('mixes palette colors as the terminal reports them, and draws plain ones as the palette', () => {
		const document = createHTMLDocument(() => {});
		const cyan = { r: 0x89, g: 0xdc, b: 0xeb };
		const palette = Array.from({ length: 16 }, (_, index) => (index === 6 ? cyan : undefined));
		setTerminalColors(document, { palette });
		const body = document.body!;
		body.innerHTML =
			'<button>a</button><span style="color: -ansi-cyan">c</span><span style="color: -ansi-red">r</span>';
		const [button, cyanText, redText] = body.children as unknown as Element[];
		const layout = new Layout(body);
		const changes = new Set([body, button!, cyanText!, redText!]);
		const ops = (): Op[] => [...layout.layout({ changes })];
		const buttonOp = (): Op | undefined =>
			ops().find((op) => 'id' in op && op.id.startsWith('BUTTON'));

		// Plain palette colors, the UA accent among them, stay keywords, which tty draws as the palette index so they
		// follow a theme change; reported or not.
		expect(buttonOp()).toMatchObject({ bg: '-ansi-cyan' });
		expect(ops()).toContainEqual(text('c', { color: '-ansi-cyan' }));
		expect(ops()).toContainEqual(text('r', { color: '-ansi-red' }));

		// The hover mix starts from the terminal's cyan, not xterm's 0 205 205: 70% of it with black.
		getUserAgentStates(button!).add('hover');
		expect(buttonOp()).toMatchObject({ bg: 'rgb(96 154 164 / 1)' });

		// A later report replaces it, and losing the palette mixes xterm's again.
		setTerminalColors(document, {
			palette: palette.map((color, index) => (index === 6 ? { r: 0, g: 0x80, b: 0x80 } : color)),
		});
		expect(buttonOp()).toMatchObject({ bg: 'rgb(0 90 90 / 1)' });
		setTerminalColors(document, {});
		expect(buttonOp()).toMatchObject({ bg: 'rgb(0 144 144 / 1)' });
	});

	it('takes a palette reported after the styles exist, in translucent mode too', () => {
		const document = createHTMLDocument(() => {});
		const palette = Array.from({ length: 16 }, () => undefined as TerminalColor | undefined);
		palette[6] = { r: 60, g: 100, b: 140 };
		palette[8] = { r: 80, g: 100, b: 120 };
		const body = document.body!;
		body.innerHTML =
			'<button>a</button><input size="2"><span style="color: color-mix(in srgb, -ansi-cyan 50%, -ansi-bright-black)">m</span>';
		const [button, input, mixed] = body.children as unknown as Element[];
		const layout = new Layout(body);
		const changes = new Set([body, button!, input!, mixed!]);
		const ops = (): Op[] => [...layout.layout({ changes })];
		const opened = (): Op[] =>
			ops().filter((op) => 'id' in op && /^(BUTTON|INPUT): \d+$/.test(op.id));

		// Before the report, the mix uses xterm's cyan 0 205 205 and bright black 127 127 127.
		expect(ops()).toContainEqual(text('m', { color: 'rgb(64 166 166 / 1)' }));
		setTerminalColors(document, { palette });
		expect(ops()).toContainEqual(text('m', { color: 'rgb(70 100 130 / 1)' }));
		// The opaque fills name palette colors, which stay the terminal's own.
		expect(opened()).toMatchObject([{ bg: '-ansi-cyan' }, { bg: '-ansi-bright-black' }]);

		setTerminalColors(document, {
			background: { r: 0x1e, g: 0x1e, b: 0x2e },
			foreground: { r: 0xcd, g: 0xd6, b: 0xf4 },
			palette,
		});
		expect(opened()).toMatchObject([
			{ bg: '-ansi-cyan', color: 'rgb(30, 30, 46)' },
			{ bg: 'rgba(0, 0, 0, 0.08)' },
		]);
		expect(ops()).toContainEqual(text('m', { color: 'rgb(70 100 130 / 1)' }));
	});

	it('inks placeholders over the fill once the terminal reports its background', () => {
		const document = createHTMLDocument(() => {});
		setTerminalColors(document, {
			background: { r: 0x1e, g: 0x1e, b: 0x2e },
			foreground: { r: 0xcd, g: 0xd6, b: 0xf4 },
		});
		setStyleEnvironment(document, { colorScheme: 'dark' });
		const body = document.body!;
		body.innerHTML = '<input placeholder="hint">';
		const layout = new Layout(body);
		const ops = (): Op[] => [...layout.layout({ changes: new Set([body, body.firstChild!]) })];

		expect(ops()).toContainEqual(text('hint', { wrap: 2, color: 'rgb(205 214 244 / 0.5)' }));
		// Placeholders and disabled text take the field's own text color, so they read inside a light panel on a dark
		// terminal.
		body.innerHTML =
			'<div style="color: black"><input placeholder="hint"><input disabled value="off"></div>';
		const panel = body.firstChild!;
		const panelOps = (): Op[] => [
			...layout.layout({ changes: new Set([body, panel, ...panel.childNodes]) }),
		];
		expect(panelOps()).toContainEqual(text('hint', { wrap: 2, color: 'rgb(0 0 0 / 0.5)' }));
		expect(panelOps()).toContainEqual(
			expect.objectContaining({ id: expect.stringMatching(/^INPUT/), color: 'rgb(0 0 0 / 0.4)' }),
		);
		body.innerHTML = '<input placeholder="hint">';
		// Without one, it draws in the terminal's faint text.
		setTerminalColors(document, {});
		expect(ops()).toContainEqual(text('hint', { wrap: 2, attrs: 2 }));
	});

	it('keeps disabled fields faded on hover, and fills focused checkboxes and radios', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input disabled><input type="checkbox" checked><input type="radio">';
		const [field, checkbox, radio] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const changes = new Set([body, field!, checkbox!, radio!]);
		const ops = (): Op[] => [...layout.layout({ changes })];
		const opened = (): Op[] => ops().filter((op) => 'id' in op && /^INPUT: \d+$/.test(op.id));

		getUserAgentStates(field!).add('hover');
		expect(opened()[0]).toMatchObject({ bg: '-ansi-bright-black', color: '-ansi-white' });

		checkbox!.focus();
		expect(opened()[1]).toMatchObject({ bg: '-ansi-white', color: '-ansi-black' });
		expect(ops()).toContainEqual(text('■'));
		radio!.focus();
		expect(opened()[1]).not.toHaveProperty('bg');
		expect(opened()[2]).toMatchObject({ bg: '-ansi-white', color: '-ansi-black' });
		// A click focuses it without indicating focus, so it keeps its bare mark.
		getUserAgentStates(radio!).delete('focus-visible');
		expect(opened()[2]).not.toHaveProperty('bg');
	});

	it('shows no caret in fields without a selection, which take no typing yet', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input type="email" value="a@b.c"><input type="number">';
		const [email, number] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const content = (): Op[] => [...layout.layout()].filter((op) => 'content' in op);
		email!.focus();
		expect(content()).toEqual([text('a@b.c', { wrap: 2 })]);
		number!.focus();
		expect(content()).toEqual([text('a@b.c', { wrap: 2 })]);
	});

	it('stops a word wider than a text area at its edge, and hits the text area under its handle', async () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<textarea cols="6" rows="2">ab https://example.com cd</textarea><span>X</span>';
		const layout = new Layout(body);
		const term = await createTerm({ width: 12, height: 2 });
		const { info, output } = term.render([...layout.layout()]);
		// The rows as they show, without the escape sequences that move and color the cells.
		const screen = new TextDecoder()
			.decode(output)
			.split('\u001b')
			.map((part) => part.replace(/^\[[\d;]*[A-Za-z]/, ''))
			.join('');
		expect(screen).toBe(' ab     X    https:◢    ');
		expect(layout.elementFromPoint(7, 1, info)).toBe(body.firstChild);
	});

	it('paints a drop-down as its selected option and an arrow, as wide as its widest option', async () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<select><option disabled>no</option><option> two\n words </option><optgroup><option label="widest one">x</option></optgroup></select>';
		const select = body.firstChild as Element;
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		const id = ops.slice(1).find((op) => 'id' in op);
		assert(id && 'id' in id);
		const labels = (...each: string[]): Op[] => [
			open(`${id.id} labels`, {
				layout: { direction: 'ttb', height: fixed(1) },
				clip: { vertical: true },
			}),
			...each.map((label) => text(label, { wrap: 2 })),
			close(),
			text(' ▾', { wrap: 2 }),
		];
		expect(ops.slice(1)).toEqual([
			open(id.id, {
				bg: '-ansi-bright-black',
				color: '-ansi-black',
				cursor: 'pointer',
				layout: { height: fixed(1), padding: { left: 1, right: 1 } },
			}),
			open(`${id.id} content`, {
				layout: { width: grow(), height: grow() },
				clip: { horizontal: true, vertical: true },
			}),
			...labels('two words', 'no', 'widest one'),
			close(),
			close(),
			close(),
		]);
		const term = await createTerm({ width: 40, height: 4 });
		const { info, errors } = term.render(ops);
		expect(errors).toEqual([]);
		// The widest label is 10 cells, the arrow 2 and the padding 2.
		expect(info.get(id.id)?.bounds).toMatchObject({ width: 14, height: 1 });

		select.querySelector('[label]')!.setAttribute('selected', '');
		expect([...layout.layout()].filter((op) => 'content' in op)[0]).toEqual(
			text('widest one', { wrap: 2 }),
		);
	});

	it('fades disabled text fields and drop-downs', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input disabled value="a"><select disabled><option>b</option></select>';
		const ops = [...new Layout(body).layout()];
		const boxes = ops.filter((op) => 'id' in op && /^[A-Z]+: \d+$/.test(op.id));
		const faded = { bg: '-ansi-bright-black', color: '-ansi-white', cursor: 'not-allowed' };
		expect(boxes.slice(1)).toMatchObject([faded, faded]);
	});

	it('sizes a drop-down by the cells its labels take', async () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<select><option>a</option><option>日本語</option></select>';
		const ops = [...new Layout(body).layout()];
		const id = ops.slice(1).find((op) => 'id' in op);
		assert(id && 'id' in id);
		const term = await createTerm({ width: 40, height: 4 });
		const { info, errors } = term.render(ops);
		expect(errors).toEqual([]);
		expect(info.get(id.id)?.bounds).toMatchObject({ width: 6 + 2 + 2 });
		expect(info.get(`${id.id} content`)?.bounds).toMatchObject({ width: 8 });
	});

	it('leaves list boxes to lay out their options', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<select multiple><option>a</option></select><select size="2"><option>b</option></select>';
		const ops = [...new Layout(body).layout()];
		expect(ops.filter((op) => 'content' in op)).toEqual([text('a'), text('b')]);
		expect(ops.some((op) => 'layout' in op && op.layout?.width)).toBe(false);
	});

	it('fades disabled checkboxes and radio buttons, checked or not', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<input type="checkbox" disabled><input type="checkbox" checked disabled><input type="radio" checked disabled>';
		const ops = [...new Layout(body).layout()];
		const boxes = ops.filter((op) => 'id' in op && /^INPUT: \d+$/.test(op.id));
		const faded = { color: '-ansi-bright-black', cursor: 'not-allowed' };
		expect(boxes).toMatchObject([faded, faded, faded]);
		expect(ops.filter((op) => 'content' in op)).toEqual([
			text('□'),
			// Their accent is the faded text color, which the box already draws in.
			text('■'),
			text('●'),
		]);
	});

	it('paints radio buttons as a one-cell mark in the accent color when checked', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input type="radio"><input type="RADIO" checked>';
		const [unchecked, checked] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		const ids = ops
			.slice(1)
			.flatMap((op) => ('id' in op && !op.id.endsWith(' content') ? [op.id] : []));
		// The mark's box is as wide as its `::checkmark` content, which tty measures, and a cell a character at least.
		const mark = { cursor: 'pointer', layout: { width: fit(1), height: fixed(1) } } as const;
		const cell = (id: string): Op =>
			open(`${id} content`, {
				layout: { width: grow(), height: grow() },
				clip: { horizontal: true, vertical: true },
			});
		expect(ops.slice(1)).toEqual([
			open(ids[0]!, mark),
			cell(ids[0]!),
			text('○'),
			close(),
			close(),
			open(ids[1]!, mark),
			cell(ids[1]!),
			text('●', { color: '-ansi-cyan' }),
			close(),
			close(),
			close(),
		]);

		unchecked!.toggleAttribute('checked', true);
		checked!.toggleAttribute('checked', false);
		body.style.accentColor = '-ansi-magenta';
		expect([...layout.layout()].filter((op) => 'content' in op)).toEqual([
			text('●', { color: '-ansi-magenta' }),
			text('○'),
		]);
	});

	it('lays a control out again when only its pseudo-element style changes, and replays the rest', async () => {
		const document = createHTMLDocument(() => {});
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			.on input::checkmark { content: 'x'; }
			body:has(.flag) input::checkmark { content: 'y'; }
		`);
		document.adoptedStyleSheets = [sheet];
		const body = document.body!;
		body.innerHTML = '<div><input type="checkbox"></div><div>other</div>';
		const [wrapper, other] = body.children as unknown as Element[];
		const layout = new Layout(body);
		const term = await createTerm({ width: 20, height: 2 });
		let result = term.render([...layout.layout()]);
		const marks = (ops: Op[]): string[] =>
			ops.flatMap((op) => ('content' in op && op.content !== 'other' ? [op.content] : []));

		// A class on an ancestor matches only the mark: the control lays out again, the other box replays.
		wrapper!.classList.add('on');
		let ops = [...layout.layout({ changes: new Set([wrapper!]), info: result.info })];
		expect(marks(ops)).toEqual(['x']);
		expect(ops).not.toContainEqual(text('other'));
		result = term.render(ops);

		// So does a `:has()` that a change elsewhere in the tree flips.
		wrapper!.classList.remove('on');
		other!.classList.add('flag');
		ops = [...layout.layout({ changes: new Set([wrapper!, other!]), info: result.info })];
		expect(marks(ops)).toEqual(['y']);
	});

	it('draws no handle or arrow the page turns off, and a part in its own color', () => {
		const document = createHTMLDocument(() => {});
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			textarea::-webkit-resizer { content: none; }
			select::picker-icon { color: -ansi-red; }
			input::checkmark { content: ''; }
		`);
		document.adoptedStyleSheets = [sheet];
		const body = document.body!;
		body.innerHTML =
			'<textarea></textarea><select><option>a</option></select><input type="checkbox">';
		const ops = [...new Layout(body).layout()];
		expect(ops.some((op) => 'id' in op && op.id.endsWith(' corner'))).toBe(false);
		expect(ops).toContainEqual(text(' ▾', { wrap: 2, color: '-ansi-red' }));
		// A checkbox with no mark keeps a blank cell, so it can still be clicked.
		expect(ops).toContainEqual(
			expect.objectContaining({
				id: expect.stringMatching(/^INPUT: \d+$/),
				layout: expect.objectContaining({ width: fixed(1) }),
			}),
		);
	});

	it('paints checkboxes as a one-cell mark in the accent color when checked', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<input type="checkbox"><input type="CHECKBOX" checked>';
		const [unchecked, checked] = body.children as unknown as HTMLInputElement[];
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		const ids = ops
			.slice(1)
			.flatMap((op) => ('id' in op && !op.id.endsWith(' content') ? [op.id] : []));
		// The mark's box is as wide as its `::checkmark` content, which tty measures, and a cell a character at least.
		const mark = { cursor: 'pointer', layout: { width: fit(1), height: fixed(1) } } as const;
		const cell = (id: string): Op =>
			open(`${id} content`, {
				layout: { width: grow(), height: grow() },
				clip: { horizontal: true, vertical: true },
			});
		expect(ops.slice(1)).toEqual([
			open(ids[0]!, mark),
			cell(ids[0]!),
			text('□'),
			close(),
			close(),
			open(ids[1]!, mark),
			cell(ids[1]!),
			text('■', { color: '-ansi-cyan' }),
			close(),
			close(),
			close(),
		]);

		unchecked!.toggleAttribute('checked', true);
		checked!.toggleAttribute('checked', false);
		body.style.accentColor = '-ansi-magenta';
		expect([...layout.layout()].filter((op) => 'content' in op)).toEqual([
			text('■', { color: '-ansi-magenta' }),
			text('□'),
		]);
	});

	it('maps AccentColor and AccentColorText to the palette', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.backgroundColor = 'AccentColor' as ColorValue;
		body.style.color = 'accentcolortext' as ColorValue;
		const ops = [...new Layout(body).layout()];
		expect(ops[0]).toMatchObject({ bg: '-ansi-cyan', color: '-ansi-black' });
	});

	it('lays out again subtrees whose inherited accent-color changed', async () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<div><div>a</div></div><div>b</div>';
		const outer = body.firstChild as typeof body;
		const layout = new Layout(body);
		const term = await createTerm({ width: 20, height: 4 });
		let { info } = term.render([...layout.layout()]);
		const kinds = (changes: Set<typeof body>): string[] =>
			[...layout.layout({ changes, info })].map((op) =>
				'id' in op ? 'open' : 'offset' in op ? 'replay' : 'content' in op ? 'text' : 'close',
			);

		outer.style.accentColor = 'red';
		// The inner div is unchanged but inherits a new accent, so it lays out again.
		expect(kinds(new Set([body, outer]))).toEqual([
			'open',
			'open',
			'open',
			'text',
			'close',
			'close',
			'replay',
			'close',
		]);
		({ info } = term.render([...layout.layout()]));
		expect(kinds(new Set([body]))).toEqual(['open', 'replay', 'replay', 'close']);
	});

	it('lets inline styles override the user-agent cursor and follows disabled changes', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		const button = document.createElement('button');
		body.appendChild(button);
		const layout = new Layout(body);
		const cursor = (): Op | undefined =>
			[...layout.layout({ changes: new Set([body, button]) })][1];
		expect(cursor()).toMatchObject({ cursor: 'pointer' });
		button.setAttribute('disabled', '');
		expect(cursor()).toMatchObject({ cursor: 'not-allowed' });
		button.style.cursor = 'help';
		expect(cursor()).toMatchObject({ cursor: 'help' });
	});
});

describe('kbd', () => {
	it('draws a keycap that inline styles can override', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<kbd>Ctrl</kbd><kbd style="background-color: blue">K</kbd>';
		const ops = [...new Layout(body).layout()];
		const keycap = {
			color: 'rgb(238, 238, 238)',
			bg: 'rgb(68, 68, 68)',
			layout: { padding: { left: 1 } },
			border: { color: 'rgb(238 238 238 / 0.47)', right: 'thin', bottom: 'thin' },
		};
		expect(ops).toContainEqual(expect.objectContaining(keycap));
		expect(ops).toContainEqual(expect.objectContaining({ ...keycap, bg: 'blue' }));
	});

	it('draws the edge in a translucent text color', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<kbd style="color: #111; background-color: #eee">K</kbd>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(
			expect.objectContaining({
				border: expect.objectContaining({ color: 'rgb(17 17 17 / 0.47)' }),
			}),
		);
	});

	it('mixes the edge of an AccentColorText keycap from the palette color', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<kbd style="color: AccentColorText">K</kbd>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(
			expect.objectContaining({
				color: '-ansi-black',
				border: expect.objectContaining({ color: 'rgb(0 0 0 / 0.47)' }),
			}),
		);
	});
});

describe('color-mix()', () => {
	const borderColors = (html: string): unknown[] => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML = html;
		const ops = [...new Layout(document.body!).layout()];
		return ops.flatMap((op) => ('border' in op && op.border ? [op.border.color] : []));
	};

	it.each([
		['color-mix(in srgb, red, blue)', 'rgb(128 0 128 / 1)'],
		['color-mix(in srgb, red 25%, blue)', 'rgb(64 0 191 / 1)'],
		['color-mix(in srgb, 25% red, blue 75%)', 'rgb(64 0 191 / 1)'],
		['color-mix(in srgb, red 30%, blue 30%)', 'rgb(128 0 128 / 0.6)'],
		['color-mix(in srgb, rgb(255, 0, 0) 40%, transparent)', 'rgb(255 0 0 / 0.4)'],
	])('mixes %s', (value, expected) => {
		expect(
			borderColors(`<div style="border-style: solid; border-color: ${value}">x</div>`),
		).toEqual([expected]);
	});

	it('mixes currentcolor from the nearest ancestor that sets a color', () => {
		expect(
			borderColors(
				'<div style="color: #102030"><div style="border-style: solid; border-color: color-mix(in srgb, currentcolor 50%, transparent)">x</div></div>',
			),
		).toEqual(['rgb(16 32 48 / 0.5)']);
	});

	it('mixes currentcolor in color itself from the parent', () => {
		const document = createHTMLDocument(() => {});
		document.body!.innerHTML =
			'<div style="color: #102030"><div style="color: color-mix(in srgb, currentcolor, white)">x</div></div>';
		const ops = [...new Layout(document.body!).layout()];
		expect(ops).toContainEqual(expect.objectContaining({ color: 'rgb(136 144 152 / 1)' }));
	});

	it('resolves an inherited currentcolor mix in color once, where it is declared', () => {
		expect(
			borderColors(
				'<div style="color: black"><div style="color: color-mix(in srgb, currentcolor 50%, white)"><div style="border-style: solid; border-color: color-mix(in srgb, currentcolor, transparent)">x</div></div></div>',
			),
		).toEqual(['rgb(128 128 128 / 0.5)']);
	});

	it('mixes a nested currentcolor mix', () => {
		expect(
			borderColors(
				'<div style="color: black; border-style: solid; border-color: color-mix(in srgb, color-mix(in srgb, currentcolor, red), blue)">x</div>',
			),
		).toEqual(['rgb(64 0 128 / 1)']);
	});

	it("mixes a palette color as css's default palette has it, until ui passes the terminal's", () => {
		expect(
			borderColors(
				'<div style="color: -ansi-red; border-style: solid; border-color: color-mix(in srgb, currentcolor 50%, transparent)">x</div>',
			),
		).toEqual(['rgb(205 0 0 / 0.5)']);
	});

	it('leaves a relative currentcolor with no text color set to the text color', () => {
		expect(
			borderColors(
				'<div style="border-style: solid; border-color: rgb(from currentcolor r g b / 50%)">x</div>',
			),
		).toEqual([undefined]);
	});

	it('resolves a relative currentcolor once a text color is set', () => {
		expect(
			borderColors(
				'<div style="color: #102030; border-style: solid; border-color: rgb(from currentcolor r g b / 50%)">x</div>',
			),
		).toEqual(['rgb(16 32 48 / 0.5)']);
	});

	it('passes on a mix in another space that css computes', () => {
		expect(
			borderColors(
				'<div style="border-style: solid; border-color: color-mix(in oklch, red, blue)">x</div>',
			),
		).toEqual(['oklch(0.539985 0.285449 326.642951)']);
	});

	it('passes on a currentcolor mix in another space that css computes', () => {
		expect(
			borderColors(
				'<div style="color: red; border-style: solid; border-color: color-mix(in oklch, currentcolor, blue)">x</div>',
			),
		).toEqual(['oklch(0.539985 0.285449 326.642951)']);
	});
});

describe('text-decoration', () => {
	it('underlines inline text and propagates to the text of descendants', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<div style="text-decoration: underline">a<span>b</span><div>c</div></div><span style="text-decoration-line: underline">d</span>e';
		const ops = [...new Layout(body).layout()];
		const texts = ops.flatMap((op) => ('content' in op ? [[op.content, op.underline]] : []));
		expect(texts).toEqual([
			['a', 'solid'],
			['b', 'solid'],
			['c', 'solid'],
			['d', 'solid'],
			['e', undefined],
		]);
	});

	it('cannot remove an underline an ancestor propagates', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.style.textDecoration = 'underline';
		body.innerHTML = '<span style="text-decoration: none">a</span>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { underline: 'solid' }));
	});

	it('passes the style and color, and lets an inner underline replace an outer one', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<div style="text-decoration: wavy underline red">a<span style="text-decoration: dotted underline">b</span></div><span style="text-decoration: underline currentColor double">c</span>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { underline: 'wavy', underlineColor: 'red' }));
		expect(ops).toContainEqual(text('b', { underline: 'dotted' }));
		expect(ops).toContainEqual(text('c', { underline: 'double' }));
	});

	it("draws a currentcolor underline in the decorating box's color, not the text's", () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<div style="color: red; text-decoration: underline">a<span style="color: blue">b</span></div>';
		const ops = [...new Layout(body).layout()];
		// The box's own text leaves the color to tty, which underlines in the text color.
		expect(ops).toContainEqual(text('a', { underline: 'solid' }));
		expect(ops).toContainEqual(
			text('b', { color: 'blue', underline: 'solid', underlineColor: 'red' }),
		);
	});

	it('decorates the elements browsers underline and strike through', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<u>a</u><ins>b</ins><s>c</s><strike>d</strike><del>e</del>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { underline: 'solid' }));
		expect(ops).toContainEqual(text('b', { underline: 'solid' }));
		for (const content of ['c', 'd', 'e']) {
			expect(ops).toContainEqual(text(content, { attrs: 0x40 }));
		}
	});

	it('passes a system color underline to tty as a keyword', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<span style="text-decoration: underline -ansi-red">a</span>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { underline: 'solid', underlineColor: '-ansi-red' }));
	});

	it("keeps an ancestor's underline under a transparent one", () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<span style="text-decoration: underline transparent">a</span><div style="text-decoration: underline red">b<span style="text-decoration: wavy underline rgb(0 0 0 / 0)">c</span></div>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a'));
		expect(ops).toContainEqual(text('c', { underline: 'solid', underlineColor: 'red' }));
	});

	it('underlines links', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<a href="/">link</a><a>anchor</a>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('link', { underline: 'solid' }));
		expect(ops).toContainEqual(text('anchor'));
	});

	it('strikes through text and adds a line-through to a propagated underline', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<span style="text-decoration: line-through">a</span><div style="text-decoration: underline wavy red">b<span style="text-decoration-line: line-through">c</span></div><div style="text-decoration-line: line-through">d<span style="text-decoration: underline">e</span></div>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { attrs: 0x40 }));
		expect(ops).toContainEqual(text('b', { underline: 'wavy', underlineColor: 'red' }));
		expect(ops).toContainEqual(
			text('c', { underline: 'wavy', underlineColor: 'red', attrs: 0x40 }),
		);
		expect(ops).toContainEqual(text('d', { attrs: 0x40 }));
		expect(ops).toContainEqual(text('e', { underline: 'solid', attrs: 0x40 }));
	});

	it('keeps a link nested in an inline element in the same text flow', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		// A text run carries one style, so nested text takes the outer inline element's.
		body.innerHTML = '<span>see <a href="/">here</a> now</span>';
		const ops = [...new Layout(body).layout()];
		expect(ops.filter((op) => 'content' in op)).toEqual([text('see here now')]);
	});

	it('keeps the text of undecorated inline descendants in one run', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<span style="color: red">a<span>b<span>c</span></span>d</span><span style="text-decoration: underline">e<span style="text-decoration: none">f</span></span>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('abcd', { color: 'red' }));
		expect(ops).toContainEqual(text('ef', { underline: 'solid' }));
	});

	it("lets an author's text-decoration: none remove a link's underline", () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = '<a href="/" style="text-decoration: none">plain</a>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('plain'));
	});

	it('emits styled underlines when the terminal supports them', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML = '<span style="text-decoration: wavy underline red">a</span>';
		const plain = await createTerm({ width: 4, height: 1 });
		const term = await createTerm({
			width: 4,
			height: 1,
			terminfo: {
				capabilities: { ...plain.capabilities, styledUnderline: true },
				probe: new Uint8Array(),
				keys: new Uint8Array(),
			},
		});
		const output = new TextDecoder().decode(term.render([...new Layout(root).layout()]).output);
		expect(output).toContain('\x1b[4:3m');
		expect(output).toContain('\x1b[58:');
	});

	it('falls back to a plain underline', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('div');
		root.innerHTML = '<span style="text-decoration: wavy underline red">a</span>';
		const term = await createTerm({ width: 4, height: 1 });
		expect(term.capabilities.styledUnderline).toBe(false);
		const output = new TextDecoder().decode(term.render([...new Layout(root).layout()]).output);
		expect(output).toContain('\x1b[4m');
		expect(output).not.toContain('4:3');
		expect(output).not.toContain('58:');
	});

	it('draws bold text from font-weight 600 up, inherited and overridable', () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML =
			'<span style="font-weight: bold">a</span><div style="font-weight: 600">b<span style="text-decoration: line-through">c</span><span style="font-weight: normal">d</span></div><span style="font-weight: 599">e</span>';
		const ops = [...new Layout(body).layout()];
		expect(ops).toContainEqual(text('a', { attrs: 0x01 }));
		expect(ops).toContainEqual(text('b', { attrs: 0x01 }));
		expect(ops).toContainEqual(text('c', { attrs: 0x41 }));
		expect(ops).toContainEqual(text('d', {}));
		expect(ops).toContainEqual(text('e', {}));
	});

	it('lays out an unchanged subtree again when an ancestor decoration changes', async () => {
		const document = createHTMLDocument(() => {});
		const root = document.createElement('document');
		const child = document.createElement('document');
		child.appendChild(document.createTextNode('a'));
		root.appendChild(child);
		document.body!.appendChild(root);
		const layout = new Layout(root);
		const term = await createTerm({ width: 80, height: 24 });
		const result = term.render([...layout.layout()]);

		root.style.textDecoration = 'underline';
		const ops = [...layout.layout({ changes: new Set([root]), info: result.info })];
		expect(ops).toEqual([
			open('DOCUMENT: 0'),
			open('DOCUMENT: 1'),
			text('a', { underline: 'solid' }),
			close(),
			close(),
		]);

		root.style.textDecoration = 'underline line-through';
		const struck = [...layout.layout({ changes: new Set([root]), info: result.info })];
		expect(struck).toEqual([
			open('DOCUMENT: 0'),
			open('DOCUMENT: 1'),
			text('a', { underline: 'solid', attrs: 0x40 }),
			close(),
			close(),
		]);
	});
});

function rootId(ops: Op[]): string {
	const root = ops[0];
	assert(root && 'id' in root);
	return root.id;
}

function packed(ops: Op[]): Uint8Array {
	const buffer = new ArrayBuffer(4096);
	return new Uint8Array(buffer, 0, pack(ops, buffer, 0) * 4);
}

describe('root element', () => {
	it('fills the viewport, so every cell has a box under it', async () => {
		const term = await createTerm({ width: 40, height: 12 });
		const document = createHTMLDocument(() => {});
		const div = document.createElement('div');
		div.append('hello');
		document.body!.append(div);
		const layout = new Layout(document.documentElement!);
		const ops = [...layout.layout()];
		const { info, events } = term.render(ops, { pointer: { x: 30, y: 10, down: false } });

		const root = ops[0];
		assert(root && 'id' in root);
		expect(info.get(root.id)?.bounds).toEqual({ x: 0, y: 0, width: 40, height: 12 });
		expect(events).toContainEqual({ type: 'pointerenter', id: root.id });
		expect(layout.elementFromPoint(30, 10, info)).toBe(document.documentElement);
		expect(layout.elementFromPoint(2, 0, info)).toBe(div);
	});
});

describe('box size and overflow', () => {
	it('sizes boxes from width, height, their min and max, and clips overflow', async () => {
		const document = createHTMLDocument(() => {});
		const body = document.body!;
		body.innerHTML = [
			'<div style="width: 6px; height: 2px">fixed</div>',
			'<div style="width: 50%">half</div>',
			'<div style="min-width: 3px; max-height: 4px">bounded</div>',
			'<div style="overflow: hidden">clipped</div>',
			'<div style="overflow-x: clip">sideways</div>',
		].join('');
		const opened = [...new Layout(body).layout()].filter(
			(op) => 'id' in op && op.id.startsWith('DIV'),
		);
		expect(opened).toEqual([
			open('DIV: 1', { layout: { width: fixed(6), height: fixed(2) } }),
			open('DIV: 2', { layout: { width: percent(0.5) } }),
			open('DIV: 3', { layout: { width: fit(3, 0), height: fit(0, 4) } }),
			open('DIV: 4', { clip: { horizontal: true, vertical: true } }),
			open('DIV: 5', { clip: { horizontal: true } }),
		]);

		const term = await createTerm({ width: 20, height: 4 });
		body.innerHTML = '<div style="width: 4px; overflow: clip">abcdefgh</div><div>X</div>';
		const layout = new Layout(body);
		const ops = [...layout.layout()];
		const box = ops.find((op) => 'id' in op && op.id.startsWith('DIV'));
		assert(box && 'id' in box);
		const { info } = term.render(ops);
		expect(info.get(box.id)?.bounds.width).toBe(4);
		expect(layout.elementFromPoint(4, 0, info)).toBe(body.lastChild);
	});
});
