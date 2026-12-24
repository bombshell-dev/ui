// Changes form controls at random and checks that each frame has the cells and caret a full rebuild gives. A failure is
// cut down to the changes it needs. usage: node controls-fuzz.ts [first seed] [last seed]
import { createEngine } from './engine.ts';

type Change = [kind: string, node: number, value: string | number | null];

const FIRST = Number(process.argv[2] ?? 1);
const LAST = Number(process.argv[3] ?? 100);
const STEPS = 12;

const CSS = `
	.a { color: red } .b { display: block } .c { position: relative; left: 1ch } .f { display: none }
	.h { display: contents } .i { overflow: visible }
	.d::before { content: attr(value) } .e::after { content: "!"; position: absolute }
	.a::checkmark { content: "[x]" } .b::placeholder { color: blue } .c::picker-icon { content: "v" }
	:hover::placeholder { opacity: 1 } option:checked { color: green }`;

const CONTROLS = [
	'<input>',
	'<input type=password value=abc>',
	'<input type=checkbox>',
	'<input type=radio checked>',
	'<input type=submit>',
	'<input placeholder=Name>',
	'<textarea placeholder=T>x y</textarea>',
	'<textarea></textarea>',
	'<select><option>One<option>Two three</select>',
	'<select multiple><option>A<option>B</select>',
	'<select><optgroup><option>G</optgroup><option selected>H</select>',
	'<button>B</button>',
];

const VALUES: Record<string, (string | number | null)[]> = {
	class: ['a', 'b', 'c', 'd', 'e', 'f', 'h', 'i', 'a c', ''],
	type: ['text', 'password', 'checkbox', 'radio', 'submit', 'hidden', 'file'],
	value: ['', 'v', 'a longer value', '中文'],
	placeholder: ['', 'p', 'another'],
	multiple: ['', null],
	disabled: ['', null],
	size: ['1', '3', '9'],
	live: ['', 'live', null, 'l\nm'],
	state: [0, 1, 4, 1024, 3072],
	data: ['', 'x', 'some words'],
	caret: [0, 1, 2, 3, 4],
};

async function start(html: string) {
	const e = await createEngine(50, 14, undefined, [8, 16]);
	e.doc.addStyleSheet(CSS);
	e.parse(html);
	e.frame(0);
	const elements = [...e.doc.querySelectorAll(0, 'input, textarea, select, option, optgroup, button, div')];
	const texts = elements.flatMap((n) => [...e.doc.tree.source.children(n)]).filter((n) => e.x.nodeKind(n) === 3);
	return { e, elements, texts };
}

function apply({ e }: Awaited<ReturnType<typeof start>>, [kind, node, value]: Change) {
	const { tree } = e.doc;
	const attribute = { name: kind, namespace: null, prefix: null, localName: kind, value: String(value) };
	if (kind === 'live') tree.setValue(node, value as string | null);
	else if (kind === 'state') tree.setState(node, value as number);
	else if (kind === 'data') tree.setData(node, value as string);
	else if (kind === 'caret') e.x.caret(node, value as number);
	else if (value === null) tree.removeAttribute(node, attribute);
	else tree.setAttribute(node, attribute);
}

/** The first step whose frame differs from a full rebuild's, with both grids, or null. */
async function run(html: string, steps: Change[][]) {
	const page = await start(html);
	const { e } = page;
	for (const [step, changes] of steps.entries()) {
		for (const change of changes) apply(page, change);
		e.frame(step * 16 + 16);
		const got = `caret ${e.x.caretAt()}\n${e.grid().trimEnd()}`;
		e.x.forceRebuild();
		const left = e.frame(step * 16 + 16).length;
		const want = `caret ${e.x.caretAt()}\n${e.grid().trimEnd()}`;
		if (left || got !== want) return { step, got, want };
	}
	return null;
}

/** Drops changes for as long as the rest still fail. */
async function shrink(html: string, steps: Change[][]): Promise<Change[][]> {
	for (const [i, changes] of steps.entries()) {
		for (const j of changes.keys()) {
			const fewer = steps.map((s, k) => (k === i ? s.filter((_, l) => l !== j) : s)).filter((s) => s.length);
			if (await run(html, fewer)) return shrink(html, fewer);
		}
	}
	return steps;
}

let failed = 0;
for (let seed = FIRST; seed <= LAST; seed++) {
	let state = seed * 7919;
	const below = (n: number): number => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return (state >>> 8) % n;
	};
	const pick = <T>(from: T[]): T => from[below(from.length)];
	const between = ['', ' text ', '</div><div>'];
	const html = `<body><div>${Array.from({ length: 2 + below(5) }, () => pick(CONTROLS) + pick(between)).join('')}</div>`;
	const { elements, texts } = await start(html);
	const change = (): Change => {
		const kind = pick(Object.keys(VALUES).filter((k) => k !== 'data' || texts.length));
		const nodes = kind === 'data' || (kind === 'caret' && texts.length && below(2)) ? texts : elements;
		return [kind, pick(nodes), pick(VALUES[kind])];
	};
	const steps = Array.from({ length: STEPS }, () => Array.from({ length: 1 + below(3) }, change));
	const failure = await run(html, steps);
	if (!failure) continue;
	failed++;
	const least = await shrink(html, steps.slice(0, failure.step + 1));
	const { got, want } = (await run(html, least))!;
	console.log(`FAIL seed ${seed}: ${html}\n${JSON.stringify(least)}\n--- got\n${got}\n--- rebuilt\n${want}`);
	if (failed === 5) break;
}
console.log(failed ? `${failed} failed` : `all ok (seeds ${FIRST} to ${LAST})`);
process.exit(failed ? 1 : 0);
