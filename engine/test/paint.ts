// What paint makes of text and boxes, and the bytes for it: decoration lines, links, visibility, the case of letters and
// what scroll containers cut.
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

// The first element with the attributes given, by count.
function having(e: Page, count: number, n = 0): number {
	for (let c = e.x.nodeFirst(n); c > 0; c = e.x.nodeNext(c)) {
		if (e.x.nodeKind(c) === 2 && e.x.nodeAttrCount(c) === count) return c;
		const found = having(e, count, c);
		if (found) return found;
	}
	return 0;
}
const text = (b: Uint8Array) => new TextDecoder().decode(b);
const styled = { trueColor: true, colors: 256, syncOutput: false, pointerShape: false, styledUnderline: true };
// The parameters of the escape sequence that styles the first cell.
async function sgr(html: string, css = '', caps: Partial<typeof styled> = {}) {
	const e = await createEngine(24, 4);
	e.capabilities({ ...styled, ...caps });
	e.doc.addStyleSheet(css);
	e.parse(`<body>${html}`);
	return /\x1b\[0;?([^m]*);39;49m/.exec(text(e.frame(0)))?.[1] ?? 'none';
}
for (const [style, n] of [['solid', '4'], ['double', '4:2'], ['wavy', '4:3'], ['dotted', '4:4'], ['dashed', '4:5']] as const) {
	check(`a ${style} underline`, await sgr(`<u style="text-decoration-style:${style}">a</u>`), n);
}
check('a plain one where the terminal has no styles', await sgr('<u style="text-decoration:underline wavy red">a</u>', '', { styledUnderline: false }), '4');
check('a color', await sgr('<u style="text-decoration:underline wavy rgb(1 2 3)">a</u>'), '4:3;58:2::1:2:3');
check('in 256 colors', await sgr('<u style="text-decoration-color:rgb(255 0 0)">a</u>', '', { trueColor: false }), '4;58:5:196');
check('currentcolor is left to the terminal', await sgr('<u style="text-decoration-color:currentcolor">a</u>'), '4');
check('transparent draws no line', await sgr('<u style="text-decoration-color:transparent">a</u>'), '');
check('an overline', await sgr('<b style="font-weight:400;text-decoration:underline overline">a</b>'), '4;53');
check('the innermost underline wins', await sgr('<u style="text-decoration-style:wavy"><u style="text-decoration-style:dotted">a</u></u>'), '4:4');
check('a line keeps the color of the element that draws it', /58[^;]*/.exec(text(await (async () => {
	const e = await createEngine(24, 4);
	e.capabilities(styled);
	e.parse('<body><u style="color:rgb(9 8 7)"><b style="color:rgb(1 1 1)">a</b></u>');
	return e.frame(0);
})()))?.[0], '58:2::9:8:7');
{
	const e = await page('<body><u style="text-decoration-style:solid">ab</u>cd');
	e.capabilities(styled);
	e.frame(0);
	const u = having(e, 1);
	e.doc.tree.setAttribute(u, { name: 'style', namespace: null, prefix: null, localName: 'style', value: 'text-decoration-style:dashed' });
	check('a new style redraws its cells alone', text(e.frame(16)), '\x1b[1;1H\x1b[0;4:5;39;49mab\x1b[0m');
}

// The cells of a row by link: a letter for each target in order, . for none.
const linked = (e: Page, y: number, n: number) => Array.from({ length: n }, (_, x) => e.x.cellLink(x, y) ? String.fromCharCode(96 + e.x.cellLink(x, y)) : '.').join('');
const NOLINE = 'a{text-decoration:none}';
{
	const e = await page('<body>x<a href="https://a.b/?c=d">ab <b>c</b></a>x', NOLINE);
	check('a link covers its text, spaces and children included', linked(e, 0, 7), '.aaaa..');
}
check('and nothing else in its box', linked(await page('<body><a href="u:1">ab</a>', 'a{display:block;padding:0 2px;border-left:1px solid;text-decoration:none}'), 0, 8), '...aa...');
check('a link without a target is none', linked(await page('<body><a href="">ab</a><a>cd</a>', NOLINE), 0, 4), '....');
// A terminal can't show half of a wide character, and writing one in the last column wraps it onto the next line.
{
	const wide = async (name: string, css: string, body: string, want: string) => {
		const e = await createEngine(8, 2);
		e.doc.addStyleSheet(css);
		e.parse(`<body>${body}`);
		const sent = text(e.frame(0));
		check(`half a wide character ${name}`, [rows(e)[0], sent.includes('漢')], [want, want.includes('漢')]);
		return e;
	};
	await wide('at the end of the screen', 'p{margin:0;white-space:nowrap;width:8px;overflow:clip}', '<p>abcdefg漢x</p>', 'abcdefg');
	await wide('past the end of a clip', 'p{margin:0;white-space:nowrap;width:3px;overflow:clip}', '<p>ab漢</p>', 'ab');
	await wide('before the start of a clip', 'p{margin:0;width:6px;overflow:clip}b{margin-left:-1px;font-weight:normal}', '<p><b>漢b</b></p>', ' b');
	await wide('with its second half covered', 'i{position:absolute;left:2px;top:0;font-style:normal}', 'a漢b<i>-</i>', 'a -b');
	await wide('with its first half covered', 'i{position:absolute;left:1px;top:0;font-style:normal}', 'a漢b<i>-</i>', 'a- b');
	await wide('left whole', '', 'a漢b', 'a漢b');
	const e = await page('<body>a漢b<i></i>', 'i{position:absolute;left:2px;top:0;font-style:normal}');
	e.frame(0);
	const i = e.doc.querySelectorAll(0, 'i')[0]!;
	const t = e.doc.tree.createText('-');
	e.doc.tree.insert(i, t, null);
	check('a repaint of one half clears the other', text(e.frame(16)), '\x1b[1;2H\x1b[0;39;49m -\x1b[0m');
	e.doc.tree.remove(t);
	check('and draws it again when it is whole', text(e.frame(32)), '\x1b[1;2H\x1b[0;39;49m漢\x1b[0m');
}
for (const href of ['/docs', '#top', '?q', '//a.b/c', 'docs/a:b', '1a:b', ':x', 'javascript:x()', ' JavaScript:x()', 'java&#9;script:x()', '/é']) {
	const e = await page(`<body><a href="${href}">ab</a>`, NOLINE);
	check(`href="${href}" is no link, and no mistake`, [linked(e, 0, 2), e.x.hrefInvalid()], ['..', 0]);
}
for (const href of ['https://a.b/', 'mailto:a@b.c', 'file:///a', 'vscode-x+y.z:a', 'javascripts:a', 'HTTPS://a.b/']) {
	check(`${href} is`, linked(await page(`<body><a href="${href}">ab</a>`, NOLINE), 0, 2), 'aa');
}
check('without the space around it', text((await createEngine(8, 1).then((e) => (e.parse('<body><a href=" \n u:1 ">ab</a>'), e))).frame(0)).slice(0, 10), '\x1b]8;;u:1\x1b\\');
check('a relative link in a link is not part of it', linked(await page('<body><a href="u:1">a<object><a href="/b">b</a></object></a>', NOLINE), 0, 2), 'a.');
check('the same target is the same link', linked(await page('<body><a href="u:1">a</a><a href="u:2">b</a><a href="u:1">c</a>', NOLINE), 0, 3), 'aba');
check('both cells of a wide character', linked(await page('<body><a href="u:1">漢</a>x', NOLINE), 0, 3), 'aa.');
check('text in a box a link holds', linked(await page('<body><a href="u:1">a<i>b</i></a>', `${NOLINE}i{display:inline-block;padding-left:1px}`), 0, 4), 'a.a.');
check('a box over a link takes its place', linked(await page('<body><a href="u:1">abcd</a><p>x</p>', `${NOLINE}p{position:absolute;left:1px;top:0;width:2px;height:1px}`), 0, 4), 'a..a');
{
	const e = await createEngine(24, 4);
	e.doc.addStyleSheet(NOLINE);
	e.parse('<body><a href="u:1">ab</a>c<a href="u:1">d</a>');
	const open = '\x1b]8;;u:1\x1b\\', shut = '\x1b]8;;\x1b\\';
	check('the bytes', text(e.frame(0)).split(' ')[0], `${open}\x1b[1;1H\x1b[0;39;49mab${shut}c${open}d${shut}`);
	const a = having(e, 1);
	const href = (value: string) => e.doc.tree.setAttribute(a, { name: 'href', namespace: null, prefix: null, localName: 'href', value });
	href('u:3');
	check('a new target redraws its cells alone', text(e.frame(16)), `\x1b]8;;u:3\x1b\\\x1b[1;1H\x1b[0;39;49mab${shut}\x1b[0m`);
	href('u:3');
	check('and the same one nothing', text(e.frame(32)), '');
	href('u:\x1b\\\x1b]2;x\x1b\\');
	check('a target that could end the sequence is left out', [text(e.frame(48)), e.x.hrefInvalid()], [`\x1b[1;1H\x1b[0;39;49mab\x1b[0m`, 1]);
	const long = 'u:' + 'x'.repeat(200000);
	href(long);
	check('a long target', [text(e.frame(64)).includes(long), e.x.hrefInvalid()], [true, 0]);
	const title = 't'.repeat(4096);
	href(`${long}y`);
	e.title(title);
	check('and a full title after it', text(e.frame(70)).endsWith(`${shut}\x1b[0m\x1b[22;2t\x1b]2;${title}\x1b\\`), true);
	for (let i = 0; i < 5000; i++) {
		href(`u:${i}`);
		e.frame(80 + i);
	}
	href('u:1');
	const last = text(e.frame(9000));
	check('targets no cell shows are dropped', [last.includes('u:1\x1b'), e.x.cellLink(0, 0) === e.x.cellLink(3, 0), e.x.linkSize(e.x.cellLink(0, 0)), e.x.cellLink(0, 0) < 2000], [true, true, 3, true]);
}
{
	const [w, h] = [200, 60];
	const e = await createEngine(w, h);
	e.doc.addStyleSheet('div{white-space:pre;height:1px}');
	const cell = (i: number) => `<b style="font-style:italic;text-decoration:underline line-through;color:rgb(200 100 ${100 + i % 150});background-color:rgb(${100 + i % 149} 200 100)">\u{1f130}${'\u{1e8d0}'.repeat(8)}</b>`;
	e.parse('<body>' + Array.from({ length: h }, (_, y) => `<div>${Array.from({ length: w }, (_, x) => cell(y * w + x)).join('')}</div>`).join(''));
	check('the heaviest cells fit the output', e.frame(0).length > w * h * 80, true);
}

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
{
	const cut = async (style: string) => rows(await page('<body><div id=a><p>one two</p><p>three</p></div>', `#a{width:4px;height:1px;white-space:pre;${style}}`));
	check('overflow-x: clip cuts lines short alone', await cut('overflow-x:clip'), ['one', 'thre']);
	check('overflow-y: clip cuts lines off alone', await cut('overflow-y:clip'), ['one two']);
	check('overflow-y: hidden scrolls the other way too', await cut('overflow-y:hidden'), ['one']);
}
check('a sticky footer', rows(await page('<body><div id=a><p>1</p><p>2</p><p>3</p><p id=f>foot</p></div>', '#a{height:3px;overflow:auto}#f{position:sticky;bottom:0;background-color:black}')), ['1', '2', 'foot']);

{
	const bg = (e: Page) => [e.x.cellBg(0, 0), e.x.cellBg(23, 3)].map((c) => (c >>> 0).toString(16));
	const hue = (style: string) => `<body style="${style}"><p>a`;
	check('body is as tall as its content, so what follows it shows', rows(await page('<body><p>a</p>', 'html::after{content:"b"}')), ['a', 'b']);
	check("body's background covers the screen", bg(await page(hue('background-color:rgb(0 0 255)'))), ['ff0000ff', 'ff0000ff']);
	check('unless the root has one', bg(await page(hue('background-color:rgb(0 0 255)'), 'html{background-color:rgb(255 0 0)}')), ['ff0000ff', 'ffff0000']);
	const e = await page(hue('background-color:rgb(0 0 255 / 0.5)'));
	check('a translucent one is painted once', bg(e)[0], bg(e)[1]);
	const root = e.x.nodeFirst(0);
	check('an empty cell belongs to the root', e.x.hit(23, 3), root);
	let body = e.x.nodeFirst(root);
	while (e.x.nodeNext(body) > 0) body = e.x.nodeNext(body);
	e.doc.tree.setAttribute(body, { namespace: null, prefix: null, localName: 'style', value: 'background-color:rgb(0 255 0)' });
	e.frame(16);
	check('and repainted there when it changes', bg(e), ['ff00ff00', 'ff00ff00']);
}

{
	const e = await createEngine(24, 6, undefined, [8, 16]);
	e.doc.addStyleSheet('p{border-bottom:1px solid red;height:1lh;box-sizing:border-box;width:3ch}#b{text-decoration:underline line-through wavy}#c{height:auto}');
	e.parse('<body><p>a</p><p id=b>b</p><p></p><p id=c>c</p><input style="border-bottom:1px solid;box-sizing:border-box;display:block">');
	e.capabilities(styled);
	e.frame(0);
	const attrs = (y: number, n: number) => Array.from({ length: n }, (_, x) => e.x.cellAttr(x, y) & 4332);
	check('a bottom border with no row of its own takes none', rows(e), ['a', 'b', '───', 'c', '───']);
	check('it underlines the box, in its color', [attrs(0, 4), (e.x.cellLine(2, 0) >>> 0).toString(16)], [[4, 4, 4, 0], 'ffff0000']);
	check("in place of the text's own underline", attrs(1, 3), [12, 4, 4]);
	check('an empty field too', attrs(5, 23), [...Array(20).fill(4), 0, 0, 0]);
}

{
	const e = await createEngine(24, 1, undefined, [8, 16]);
	e.doc.addStyleSheet('p{border-bottom:1px solid red;color:lime;height:1lh;box-sizing:border-box;width:5ch}');
	e.parse('<body><p>a b</p>');
	e.capabilities({ ...styled, styledUnderline: false });
	e.frame(0);
	const colors = Array.from({ length: 5 }, (_, x) => (e.x.cellFg(x, 0) >>> 0).toString(16));
	check("without colored underlines blank cells take the border's color", colors, ['ff00ff00', 'ffff0000', 'ff00ff00', 'ffff0000', 'ffff0000']);
}

{
	// No background reported: text fades toward the one it would be readable on, and a faint fill is left out.
	const at = async (css: string) => {
		const e = await page('<body><p>a</p>', `p{${css}}`);
		return [e.x.cellFg(0, 0) & 0xffffff, e.x.cellBg(0, 0) >>> 24].map((c) => c.toString(16));
	};
	check('light text fades to black over an unknown background', await at('color:rgb(255 255 255 / 0.5)'), ['808080', '0']);
	check('dark text fades to white', await at('color:rgb(0 0 0 / 0.5)'), ['7f7f7f', '0']);
	check('a faint fill is not painted', (await at('background-color:rgb(255 255 255 / 0.2)'))[1], '0');
}

{
	// The accent is a palette color, whose RGB is unknown: a transition to it jumps rather than pass through a guess.
	const e = await page('<body><p id=p>a</p>', 'p{color:gray;transition:color 100ms}.b{color:AccentColor}');
	const p = having(e, 1);
	const colors: string[] = [];
	for (const at of [0, 16, 32, 64, 160]) {
		if (at === 16) e.doc.tree.setAttribute(p, { name: 'class', namespace: null, prefix: null, localName: 'class', value: 'b' });
		e.frame(at);
		colors.push((e.x.cellFg(0, 0) >>> 0).toString(16));
	}
	check('a transition to AccentColor shows no color in between', new Set(colors).size, 2);
}

console.log(failed ? `${failed} failed` : 'all ok');
if (failed) process.exitCode = 1;
