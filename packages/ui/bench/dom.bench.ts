import { describe, test } from 'vitest';
import type { Element, Text } from '../src/dom.ts';
import {
	appendRows,
	appendRowsInPlace,
	createFrameTerm,
	rowCounts,
	rowMarkup,
	setupDom,
	setupFrame,
	type DomCase,
	type FrameFixture,
} from './dom-helpers.ts';

// Each sample rebuilds its fixture, so a fixed sample count keeps cheap operations
// from multiplying setup work the way a time budget would.
const benchmarkOptions = {
	time: 0,
	iterations: 200,
	warmupTime: 0,
	warmupIterations: 20,
};
const isConnectedReads = 1_000;

const domCases: { name: string; setup: DomCase }[] = [
	{
		name: 'set innerHTML on a connected element',
		setup: ({ host, rows }) => {
			const markup = rowMarkup(rows);
			return () => {
				host.innerHTML = markup;
			};
		},
	},
	{
		name: 'build detached, then insert',
		setup:
			({ document, host, rows }) =>
			() => {
				const fragment = document.createDocumentFragment();
				appendRows({ parent: fragment, rows });
				host.appendChild(fragment);
			},
	},
	{
		name: 'build in place',
		setup:
			({ host, rows }) =>
			() =>
				appendRowsInPlace({ parent: host, rows }),
	},
	{
		name: 'keyed reverse',
		setup: ({ host, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			return () => {
				for (const row of rowElements) host.insertBefore(row, host.firstChild);
			};
		},
	},
	{
		name: 'move rows to another connected parent',
		setup: ({ host, other, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			return () => {
				for (const row of rowElements) other.appendChild(row);
			};
		},
	},
	{
		name: 'move rows out to a fragment and back',
		setup: ({ document, host, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			return () => {
				const fragment = document.createDocumentFragment();
				for (const row of rowElements) fragment.appendChild(row);
				host.appendChild(fragment);
			};
		},
	},
	{
		name: 'remove all rows',
		setup: ({ host, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			return () => {
				for (const row of rowElements) host.removeChild(row);
			};
		},
	},
	{
		name: 'remove subtree, update it detached, reinsert',
		setup: ({ document, host, other, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			return () => {
				host.remove();
				for (const row of rowElements) row.setAttribute('class', 'row updated');
				document.body!.insertBefore(host, other);
			};
		},
	},
	{
		name: 'update attributes and text while connected',
		setup: ({ host, rows }) => {
			const rowElements = appendRows({ parent: host, rows });
			const labels = rowElements.map(labelText);
			return () => {
				for (const row of rowElements) row.setAttribute('class', 'row updated');
				for (const label of labels) label.data += '!';
			};
		},
	},
	{
		name: `read isConnected ${isConnectedReads}× on a node nested one level per row`,
		setup: ({ document, host, rows }) => {
			let deepest = host;
			for (let depth = 0; depth < rows; depth++) {
				const child = document.createElement('div');
				deepest.appendChild(child);
				deepest = child;
			}
			return () => {
				let connected = 0;
				for (let read = 0; read < isConnectedReads; read++) {
					if (deepest.isConnected) connected++;
				}
				return connected;
			};
		},
	},
];

/** Fixture setup for a full frame; returns the mutation rendered by the timed frame. */
type FrameCase = (fixture: FrameFixture) => () => void;

const frameCases: { name: string; setup: FrameCase }[] = [
	{
		name: 'reinsert unchanged subtree',
		setup: ({ host, other }) => {
			const root = host.parentNode!;
			return () => {
				host.remove();
				root.insertBefore(host, other);
			};
		},
	},
	{
		name: 'update one row while detached, then reinsert',
		setup: ({ host, other }) => {
			const root = host.parentNode!;
			const label = labelText(host.firstElementChild!);
			return () => {
				host.remove();
				label.data = 'changed';
				root.insertBefore(host, other);
			};
		},
	},
	{
		name: 'move subtree between connected parents',
		setup:
			({ host, other }) =>
			() =>
				other.appendChild(host),
	},
	{
		name: 'keyed reverse',
		setup: ({ host }) => {
			const rowElements = [...host.children];
			return () => {
				for (const row of rowElements) host.insertBefore(row, host.firstChild);
			};
		},
	},
	{
		name: 'update one row while connected',
		setup: ({ host }) => {
			const label = labelText(host.firstElementChild!);
			return () => {
				label.data = 'changed';
			};
		},
	},
];

describe('DOM operations', () => {
	test.for(domCases)('$name', { timeout: 300_000 }, async ({ setup }, { bench }) => {
		const entries = rowCounts.map((rows) => {
			let fixture: ReturnType<typeof setupDom>;
			let operation: () => unknown;
			return bench(
				`${rows} rows`,
				{
					beforeEach() {
						fixture = setupDom(rows);
						operation = setup(fixture);
						fixture.drain();
					},
					afterEach() {
						fixture.close();
					},
				},
				() => operation(),
			);
		});
		await bench.compare(...entries, benchmarkOptions);
	});
});

describe('full frame', () => {
	test.for(frameCases)('$name', { timeout: 300_000 }, async ({ setup }, { bench }) => {
		const entries = [];
		for (const rows of rowCounts) {
			const term = await createFrameTerm(rows);
			let fixture: FrameFixture;
			let mutation: () => void;
			entries.push(
				bench(
					`${rows} rows`,
					{
						async beforeEach() {
							fixture = await setupFrame({ rows, term });
							mutation = setup(fixture);
						},
						afterEach() {
							fixture.close();
						},
					},
					async () => {
						mutation();
						await fixture.frame();
					},
				),
			);
		}
		await bench.compare(...entries, benchmarkOptions);
	});
});

/** The text node inside a row's label span. */
function labelText(row: Element): Text {
	return row.firstElementChild!.firstChild as Text;
}
