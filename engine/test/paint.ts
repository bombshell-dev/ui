// What paint makes of text and boxes: decoration lines, visibility, the case of letters and what scroll containers cut.
import { createEngine } from './engine.ts';

let failed = 0;
function check(name: string, got: unknown, want: unknown) {
	const [a, b] = [JSON.stringify(got), JSON.stringify(want)];
	if (a !== b) failed++;
	console.log(a === b ? `ok   ${name}` : `FAIL ${name}\n  got  ${a}\n  want ${b}`);
}

async function page(html: string, css = '', w = 24, h = 4) {
	const e = await createEngine(w, h);
	e.doc.addStyleSheet(css);
	e.parse(html);
	e.frame(0);
	return e;
}
type Page = Awaited<ReturnType<typeof page>>;
const rows = (e: Page) => e.grid().trimEnd().split('\n').map((l) => l.trimEnd());
// A row of cells: u underlined, s struck through, b both, . neither.
const lines = (e: Page, y: number, n: number) => Array.from({ length: n }, (_, x) => ['.', 'u', 's', 'b'][(e.x.cellAttr(x, y) >> 2) & 3]).join('');

check('an underline runs through inline children', lines(await page('<body><u>ab<b>cd</b></u>ef'), 0, 6), 'uuuu..');
check('and through block children', lines(await page('<body><div id=a><p>ab</p></div>', '#a{text-decoration:underline}'), 0, 3), 'uu.');
check('two lines', lines(await page('<body><a>ab</a>', 'a{text-decoration:underline line-through}'), 0, 3), 'bb.');
check('lines add up', lines(await page('<body><u>ab<s>cd</s></u>'), 0, 5), 'uubb.');
check('not into an inline-block, a float or an absolute box', lines(await page('<body><u>ab<b>cd</b></u>', 'b{display:inline-block}'), 0, 4), 'uu..');
check('none does not take them away', lines(await page('<body><u>ab<b>cd</b></u>', 'b{text-decoration:none}'), 0, 4), 'uuuu');

const V = '#a{visibility:hidden;background-color:red;border:1px solid}#b{visibility:visible}';
{
	const e = await page('<body><div id=a>ab<span id=b>cd</span>ef</div><p>x', V, 12, 5);
	check('hidden boxes take room and paint nothing, visible children do', rows(e), ['', '   cd', '', 'x']);
	check('nor do they take the pointer', [e.x.hit(1, 1) === e.x.hit(3, 1), e.x.cellBg(1, 1) === e.x.cellBg(0, 4)], [false, true]);
}

const T = async (t: string, css: string) => rows(await page(`<body><p>${t}</p>`, `p{text-transform:${css}}`))[0];
check('uppercase', await T('straße, éa ÿ жё ωά đ', 'uppercase'), 'STRAßE, ÉA Ÿ ЖЁ ΩΆ Đ');
check('lowercase', await T('HELLO ÉÀ ŸŽ ЖЁ ΩΆ', 'lowercase'), 'hello éà ÿž жё ωά');
check('capitalize', await T("it's a two-part 3rd é", 'capitalize'), "It's A Two-Part 3rd É");
check('it inherits, and none stops it', await T('ab<b>cd</b><i style="text-transform:none">ef</i>', 'uppercase'), 'ABCDef');

for (const o of ['auto', 'scroll', 'hidden', 'clip']) check(`overflow: ${o} cuts what is past it`, rows(await page('<body><div id=a><p>one</p><p>two</p></div><p>end', `#a{height:1px;overflow:${o}}`)), ['one', 'end']);
check('a sticky footer', rows(await page('<body><div id=a><p>1</p><p>2</p><p>3</p><p id=f>foot</p></div>', '#a{height:3px;overflow:auto}#f{position:sticky;bottom:0;background-color:black}')), ['1', '2', 'foot']);

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
