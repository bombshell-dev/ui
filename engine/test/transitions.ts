// Transitions an element lets go of are freed, so restyling it stays constant-time however often it transitions, while
// one the host holds (as css's AnimationHost holds each animation it wraps) stays readable.
import { createEngine } from './engine.ts';

let failed = 0;
function eq(name: string, got: unknown, want: unknown) {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
}

const e = await createEngine(40, 4);
e.doc.addStyleSheet(`.bar { display: block; width: 0px; height: 1px; background-color: red; transition: width 50ms linear }`);
const HTML = 'http://www.w3.org/1999/xhtml';
const attr = (n: string, v: string) => ({ name: n, namespace: null, prefix: null, localName: n, value: v });
const t = e.doc.tree;
const root = t.createElement('div', HTML, []);
t.insert(0, root, null);
const bar = t.createElement('div', HTML, [attr('class', 'bar')]);
t.insert(root, bar, null);
const setWidth = (w: number) => t.setAttribute(bar, attr('style', `width: ${w}px`));
let now = 0;
e.frame(now);

for (let i = 1; i <= 200; i++) {
	setWidth(i % 30);
	for (let f = 0; f < 5; f++) e.frame((now += 16));
}
eq('200 transitions on one element leave at most two effects on it', e.x.effectStats(2, 64) <= 2, true);
eq('the animation log stays empty until a host turns it on', e.x.effectStats(3, 0), 0);

setWidth(7);
e.frame((now += 16));
const n = e.x.animList(0, 1);
const listed = Array.from(new Int32Array(e.x.memory.buffer, e.x.listAddr(), n));
eq('the running transition is listed', listed.length, 1);
for (const a of listed) e.x.animHold(a, 1);
setWidth(20);
for (let f = 0; f < 10; f++) e.frame((now += 16));
eq('a held transition stays readable after it is replaced and done', listed.map((a) => e.x.animRead(a) >= 0), [true]);
eq('the unheld one that replaced it is freed once its property changes again', (() => {
	setWidth(3);
	for (let f = 0; f < 10; f++) e.frame((now += 16));
	return e.x.effectStats(2, 64) <= 3;
})(), true);
for (const a of listed) e.x.animHold(a, -1);
eq('released, it is freed at once', listed.map((a) => e.x.animRead(a) >= 0), [false]);

e.x.animLogOn(1);
setWidth(14);
for (let f = 0; f < 10; f++) e.frame((now += 16));
eq('with logging on, transitions record events', e.x.effectStats(3, 0) > 0, true);
e.x.animLogOn(0);
eq('turning it off drops them', e.x.effectStats(3, 0), 0);

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
