// The user-agent stylesheet's links and form controls: their boxes in px at 8 by 16 to a cell, their fills and cursors,
// then the values and parts they show, and that every change to those leaves the cells a full rebuild makes.
import { State } from '../../../css/src/tree-source.ts';
import { createEngine } from './engine.ts';

let failed = 0;
async function check(html: string, want: { box?: string; attr?: number; shape?: string; same?: string; differs?: string }, state = 0) {
	const open = async (h: string, bits: number) => {
		const e = await createEngine(40, 6, undefined, [8, 16]);
		e.x.pointerShapes(1);
		// Translucent fills need to know what they're over.
		e.update([{ type: 'capability', key: 'background-color', value: { r: 20, g: 20, b: 30 } }]);
		e.parse(`<body>${h}`);
		e.frame(0);
		const body = e.x.nodeNext(e.x.nodeFirst(e.x.nodeFirst(0)));
		const n = e.x.nodeFirst(body);
		if (bits) e.doc.tree.setState(n, bits);
		e.x.pointer(0, 0);
		return { e, n, out: new TextDecoder().decode(e.frame(0)), bg: () => e.x.cellBg(0, 0) >>> 0 };
	};
	const a = await open(html, state);
	const bad: string[] = [];
	const box = [a.e.x.boxW(a.n), a.e.x.boxH(a.n)].join(' by ');
	if (want.box && box !== want.box) bad.push(`box ${box}, want ${want.box}`);
	if (want.attr && !(a.e.x.cellAttr(0, 0) & want.attr)) bad.push(`attributes ${a.e.x.cellAttr(0, 0)}, want ${want.attr}`);
	const shape = /\x1b\]22;([a-z-]*)/.exec(a.out)?.[1] ?? 'default';
	if (want.shape && shape !== want.shape) bad.push(`cursor ${shape}, want ${want.shape}`);
	if (want.differs && a.bg() === (await open(want.differs, 0)).bg()) bad.push(`filled like ${want.differs}`);
	if (want.same && a.bg() !== (await open(want.same, 0)).bg()) bad.push(`filled unlike ${want.same}`);
	if (bad.length) failed++;
	console.log(`${bad.length ? 'FAIL' : 'ok  '} ${html}${state ? ` in state ${state}` : ''}${bad.length ? `: ${bad.join('; ')}` : ''}`);
}

await check('<a href=x>link</a>', { box: '32 by 16', attr: 4, shape: 'pointer' });
await check('<a>no link</a>', { shape: 'default' });
await check('<strike>x</strike>', { attr: 8 });
await check('<input>', { box: '176 by 16', shape: 'text', differs: '<p>x</p>' });
await check('<input>', { differs: '<input>' }, State.Hover);
await check('<input>', { differs: '<input>' }, State.Focus);
await check('<input disabled>', { shape: 'not-allowed' });
await check('<input type=CHECKBOX>', { box: '8 by 16', shape: 'pointer', same: '<p>x</p>' });
await check('<input type=radio>', { box: '8 by 16', shape: 'pointer' });
await check('<input type=submit>', { shape: 'pointer', same: '<button>x</button>' });
await check('<input type=hidden>', { box: 'NaN by NaN' });
await check('<textarea>one\ntwo</textarea>', { box: '176 by 32', shape: 'text' });
await check('<button>Save</button>', { box: '48 by 16', shape: 'pointer', same: '<p style="background-color:-ansi-cyan">x</p>' });
await check('<button>Save</button>', { same: '<p style="background-color:-ansi-bright-cyan">x</p>' }, State.Hover);
await check('<button>Save</button>', { same: '<p style="background-color:-ansi-white">x</p>' }, State.Focus | State.FocusVisible);
await check('<button disabled>Save</button>', { shape: 'not-allowed' });

async function page(html: string, css = '', cols = 60) {
	const e = await createEngine(cols, 8, undefined, [8, 16]);
	// Half opacity needs to know the colors it is between.
	e.update([
		{ type: 'capability', key: 'background-color', value: { r: 0, g: 0, b: 0 } },
		{ type: 'capability', key: 'foreground-color', value: { r: 200, g: 200, b: 200 } },
	]);
	e.doc.addStyleSheet(css);
	e.parse(`<body>${html}`);
	e.frame(0);
	const { tree } = e.doc;
	const el = (selector: string): number => e.doc.querySelector(0, selector);
	let ms = 0;
	return {
		e,
		tree,
		el,
		set: (selector: string, name: string, value: string) =>
			tree.setAttribute(el(selector), { name, namespace: null, prefix: null, localName: name, value }),
		grid: () => e.grid().replaceAll('\u00a0', ' ').replace(/ +$/gm, ''),
		/** A frame's grid, once a full rebuild gives the same cells. */
		next(): string {
			e.frame((ms += 16));
			const grid = this.grid();
			e.x.forceRebuild();
			const left = e.frame(ms).length;
			if (left) eq('a full rebuild changes nothing', left, 0);
			return grid;
		},
	};
}

function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n--- got\n${JSON.stringify(got)}\n--- want\n${JSON.stringify(want)}`}`);
}

for (const [html, want] of [
	['<input value="a  b"> <input size=3 value=abcdef>|', ' a  b                   abc |'],
	['<input value="a&#10;b">|', ' ab                   |'],
	['<input type=password value="añ中">|', ' •••                  |'],
	['<input type=number value=12> <input type=nonsense value=x>', ' 12                     x'],
	['<input type=hidden value=x>|', '|'],
	['<input type=checkbox><input type=checkbox checked><input type=radio><input type=radio checked>|', '□■○●|'],
	['<input type=submit> <input type=reset> <input type=button value=Go> <input type=submit value=Send> <input type=button>|', ' Submit   Reset   Go   Send    |'],
	['<input placeholder=Name>|<input placeholder=Name value=x>|', ' Name                 | x                    |'],
	['<input type=checkbox placeholder=Name>|', '□|'],
	['<textarea cols=5 rows=3>one two  three</textarea>|', null],
	['<select><option>One<option selected> Three  x <option>A much longer</select>|', ' Three x       ▾ |'],
	['<select><option disabled>One<option>Two</select>|', ' Two ▾ |'],
	['<select><optgroup label=g><option>One<option>中中</optgroup></select>|', ' One  ▾ |'],
	['<select></select>|', ' ▾ |'],
	['<select multiple><option>One<option>Two</select>|', ' OneTwo |'],
] as [string, string | null][]) {
	const p = await page(html);
	if (want !== null) eq(html, p.grid(), want);
	else eq(html, p.grid(), ' one           \n two           \n three |'.replace(/ +$/gm, ''));
}

{
	const p = await page('<input id=c type=checkbox checked><input id=t placeholder=Name>');
	const fg = (x: number) => p.e.x.cellFg(x, 0) >>> 0;
	eq('a checked mark is cyan', fg(0), 0x100 + 6);
	eq('a placeholder is half as strong as text', [fg(2) & 0xff, p.e.x.cellBg(2, 0) & 0xff].map(Math.round), [110, 20]);
	eq('parts are hit as their control', [p.e.x.hit(0, 0), p.e.x.hit(2, 0)], [p.el('#c'), p.el('#t')]);
	p.tree.setState(p.el('#c'), State.CheckedSet);
	eq('unchecking', p.next(), '□ Name');
	p.set('#c', 'type', 'radio');
	eq('another type', p.next(), '○ Name');
}

{
	const p = await page('<input id=t placeholder=Name>|');
	const t = p.el('#t');
	p.e.x.caret(t, 0);
	p.next();
	eq('the caret of an empty field', p.e.x.caretAt(), 1);
	p.tree.setValue(t, 'typed');
	p.e.x.caret(t, 5);
	eq('a live value replaces the placeholder', p.next(), ' typed                |');
	eq('and has the caret', p.e.x.caretAt(), 6);
	p.e.x.caret(t, 2);
	p.next();
	eq('the caret moves in it', p.e.x.caretAt(), 3);
	p.set('#t', 'type', 'password');
	eq('a password hides it', p.next(), ' •••••                |');
	p.tree.setValue(t, '');
	eq('an emptied field shows the placeholder', p.next(), ' Name                 |');
	p.set('#t', 'placeholder', 'Other');
	eq('which can change', p.next(), ' Other                |');
	p.tree.setValue(t, null);
	p.set('#t', 'value', 'default');
	eq('the value attribute counts without a live value', p.next(), ' •••••••              |');
	p.set('#t', 'size', '4');
	eq('a new size', p.next(), ' •••• |');
	p.tree.setState(t, State.Hover);
	eq('hovering keeps it', p.next(), ' •••• |');
}

{
	const p = await page('<textarea>ab\ncd</textarea>');
	const text = p.tree.source.children(p.el('textarea'))[0];
	p.e.x.caret(text, 4);
	p.next();
	eq('the caret of a textarea is on its text node', p.e.x.caretAt(), 65536 + 2);
	p.tree.setData(text, 'x\nyz');
	eq('its text changes', p.next(), ' x\n yz');
	p.tree.setValue(p.el('textarea'), 'live');
	eq('a live value hides its text', p.next(), ' live');
	p.e.x.caret(p.el('textarea'), 4);
	p.next();
	eq('with the caret on the element', p.e.x.caretAt(), 5);
}

{
	const p = await page('<select><option id=a>One<option id=b>Two</select>|');
	p.tree.setState(p.el('#b'), State.CheckedSet | State.Checked);
	eq('selecting an option', p.next(), ' Two ▾ |');
	p.tree.setData(p.tree.source.children(p.el('#a'))[0], 'Longer');
	eq('another option grows', p.next(), ' Two    ▾ |');
	p.set('#b', 'class', 'x');
	eq('an option restyles', p.next(), ' Two    ▾ |');
	p.set('select', 'disabled', '');
	eq('a disabled select keeps its option', p.next(), ' Two    ▾ |');
	p.set('select', 'size', '2');
	eq('a list box has no icon', p.next().includes('▾'), false);
	p.set('select', 'size', '1');
	eq('and a drop-down again', p.next(), ' Two    ▾ |');
	p.set('select', 'multiple', '');
	eq('multiple', p.next(), ' LongerTwo |');
	p.set('#b', 'class', 'y');
	p.tree.removeAttribute(p.el('select'), { name: 'multiple', namespace: null, prefix: null, localName: 'multiple', value: '' });
	eq('and single again', p.next(), ' Two    ▾ |');
}

{
	const css = 'input::checkmark { content: "[ ]" } input:checked::checkmark { content: "[x]" } input { width: auto !important } select::picker-icon { content: none } input::after { content: "!" }';
	const p = await page('<input type=checkbox checked><select><option>One</select>|', css);
	eq('author styles', p.grid(), '[x]! One |');
}

{
	const options = '<option>some option text'.repeat(5000);
	const p = await page(`<select>${options}</select>`.repeat(3));
	const t0 = performance.now();
	p.tree.setState(p.el('select'), State.Hover);
	p.next();
	const ms = performance.now() - t0;
	eq('long lists stay quick', ms < 2000, true);
}

{
	const t0 = performance.now();
	const p = await page('<input size=1e300><textarea rows=99999999999 cols=1e30>x</textarea><input size=0><input size=-5>');
	eq('no size takes long to paint', [p.e.x.boxW(p.el('input')) > 1e6, performance.now() - t0 < 2000], [true, true]);
}
console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
