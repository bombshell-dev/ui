/* oxlint-disable bombshell-dev/exported-function-async */
import { createTerm, type RenderInfo } from '@bomb.sh/tty';
import {
	createHTMLDocument,
	type Document,
	type DocumentFragment,
	type Element,
	type HTMLDocument,
	type Node,
} from '../src/dom.ts';
import { Layout } from '../src/layout.ts';
import { RenderApi } from '../src/render.ts';

export const rowCounts = [10, 100, 1_000] as const;

type Term = Awaited<ReturnType<typeof createTerm>>;
type Frames = AsyncIterator<ReadonlySet<Node>, void, void>;

export interface DomFixture {
	document: HTMLDocument;
	/** Connected parent that the rows are built into. */
	host: Element;
	/** Second connected parent, a sibling of `host`. */
	other: Element;
	rows: number;
}

/** Fixture setup; returns the timed operation. Its result is returned to the bench so reads stay live. */
export type DomCase = (fixture: DomFixture) => () => unknown;

/**
 * HTML for the same rows `appendRows` builds:
 * `<div class id><span>label</span><span data-v>value <b>n</b></span></div>`.
 */
export function rowMarkup(rows: number): string {
	let markup = '';
	for (let index = 0; index < rows; index++) {
		markup += `<div class="row r${index}" id="row-${index}"><span class="label">item ${index}</span><span data-v="${index}">value <b>${index * 7}</b></span></div>`;
	}
	return markup;
}

/** Build each row detached, then append it to `parent`. */
export function appendRows({
	parent,
	rows,
}: {
	parent: Element | DocumentFragment;
	rows: number;
}): Element[] {
	const document = parent.ownerDocument!;
	const appended: Element[] = [];
	for (let index = 0; index < rows; index++) {
		const row = document.createElement('div');
		fillRow({ document, row, index });
		parent.appendChild(row);
		appended.push(row);
	}
	return appended;
}

/** Append each empty row to `parent` first, then give it attributes and children. */
export function appendRowsInPlace({ parent, rows }: { parent: Element; rows: number }): void {
	const document = parent.ownerDocument!;
	for (let index = 0; index < rows; index++) {
		const row = document.createElement('div');
		parent.appendChild(row);
		fillRow({ document, row, index });
	}
}

function fillRow({
	document,
	row,
	index,
}: {
	document: Document;
	row: Element;
	index: number;
}): void {
	row.setAttribute('class', `row r${index}`);
	row.setAttribute('id', `row-${index}`);
	const label = document.createElement('span');
	label.setAttribute('class', 'label');
	label.appendChild(document.createTextNode(`item ${index}`));
	const value = document.createElement('span');
	value.setAttribute('data-v', String(index));
	value.appendChild(document.createTextNode('value '));
	const bold = document.createElement('b');
	bold.appendChild(document.createTextNode(String(index * 7)));
	value.appendChild(bold);
	row.appendChild(label);
	row.appendChild(value);
}

/**
 * Create a document whose notify callback is a real `RenderApi`, as in `createUI`.
 *
 * `drain()` swaps in a fresh `RenderApi` so the timed operation starts from an
 * empty change set, as it would right after a rendered frame.
 */
export function setupDom(rows: number): DomFixture & { drain(): void; close(): void } {
	const controller = new AbortController();
	let render = new RenderApi(controller.signal);
	const document = createHTMLDocument((nodes) => render.request(nodes));
	const host = document.createElement('div');
	const other = document.createElement('div');
	document.body!.appendChild(host);
	document.body!.appendChild(other);
	return {
		document,
		host,
		other,
		rows,
		drain() {
			render = new RenderApi(controller.signal);
		},
		close() {
			controller.abort();
		},
	};
}

export interface FrameFixture extends DomFixture {
	/** Render one frame: wait for the notified changes, lay out, and render to the terminal. */
	frame(): Promise<void>;
	close(): void;
}

/** A terminal that keeps every row on screen. */
export function createFrameTerm(rows: number): Promise<Term> {
	return createTerm({ width: 120, height: Math.max(rows + 10, 40) });
}

/**
 * Build rows into `host` inside a laid-out root, then render and drain the
 * first frame so the timed frame starts incremental, as in `createUI`.
 */
export async function setupFrame({
	rows,
	term,
}: {
	rows: number;
	term: Term;
}): Promise<FrameFixture> {
	const controller = new AbortController();
	const render = new RenderApi(controller.signal);
	const frames: Frames = render[Symbol.asyncIterator]();
	const document = createHTMLDocument((nodes) => render.request(nodes));
	const root = document.createElement('div');
	const host = document.createElement('div');
	const other = document.createElement('div');
	root.style.flexDirection = 'column';
	host.style.flexDirection = 'column';
	appendRows({ parent: host, rows });
	root.appendChild(host);
	root.appendChild(other);
	document.body!.appendChild(root);

	const layout = new Layout(root);
	await nextChanges(frames);
	let info: RenderInfo = term.render([...layout.layout()]).info;

	return {
		document,
		host,
		other,
		rows,
		async frame() {
			const changes = await nextChanges(frames);
			info = term.render([...layout.layout({ changes, info })]).info;
		},
		close() {
			controller.abort();
		},
	};
}

async function nextChanges(frames: Frames): Promise<ReadonlySet<Node>> {
	const result = await frames.next();
	if (result.done) throw new FrameEndedError();
	return result.value;
}

class FrameEndedError extends Error {
	constructor() {
		super('The render loop ended before the benchmark frame');
		this.name = 'FrameEndedError';
	}
}
