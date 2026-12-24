// The user-agent stylesheet's links and form controls: their boxes in px at 8 by 16 to a cell, their fills and cursors.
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
console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
