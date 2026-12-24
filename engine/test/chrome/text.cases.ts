// Text in lines: forced breaks, line-breaking rules, white space, tabs, line height, spacing, alignment and the edges
// of inline elements.
import type { Case } from './case.ts';

const at = (id: string, t = '') => `<span id=${id}>${t}</span>`;
const p = (html: string) => `<div id=p>${html}</div>`;
/** A block w cells wide: words in spans, so that each one's line shows. */
const lines = (w: number, css: string, ...words: string[]): [string, string] => [`#p{width:${w}px;${css}}`, p(words.map((t, i) => at('abcdefghij'[i]!, t)).join(''))];

// Paragraphs for text-wrap, each word its own element.
const each = (t: string, id = 'w') => t.split(' ').map((w, i) => (w[0] === '<' ? w : `<span id=${id}${i}>${w}</span>`)).join(' ');
const three = 'abcdefg abcd abc abcdefgh abcdefgh ab abcd abcdefg abc';
const five = 'abcdefgh abcd ab ab abcdef abcdef abcd abcd ab abc a abcdef abcdefg abcdef abcdef abcdef ab abcd';
const seven = `${three} ${five}`;
const wrapped: [string, string, string][] = [
	['two lines', '', p(each('abcde abcde abcdefg abcd abcd'))],
	['three lines', '', p(each(three))],
	['five lines', '', p(each(five))],
	['seven lines', '', p(each(`${seven} abc`))],
	['eight lines', '', p(each(`${seven} abc abcdefgh a a`))],
	['one word short of a third', '', p(each('abcde ab ab abcdefgh abcdefgh abcdefg'))],
	['one word of a third', '', p(each('abcde ab ab abcdefgh abcdefgh abcdefgh'))],
	['forced break', '', p(each('abc abcde abc ab abcdefg ab <br> abcdef abcd abcd abcdefgh abcdefgh abcdef abcdef'))],
	['preserved newline', '#p{white-space:pre-line}', p(`${each(three)}\n${each(five, 'v')}`)],
	['forced break at the end', '', p(`${each(five)}<br>`)],
	['indent', '#p{text-indent:5px}', p(each(five))],
	['negative indent', '#p{text-indent:-3px}', p(each(three))],
	['boxes', 'i{display:inline-block;width:3px;height:2px}', p(each(`${three} <i></i> abcd <i></i> ab`))],
	['ideographs', '', p('一二三四五「六七」八九十、一二三四五六七八九十一二三四五六。')],
	['ideographs, a last one alone', '', p('一二三四五六七八九十一二一二三四五六七八九十一二三')],
	['long word', '', p(each(`abc abcdefghijklmnopqrstuvwxyzabcdef ${three}`))],
	['long word that splits', '#p{overflow-wrap:anywhere}', p(each(`abc abcdefghijklmnopqrstuvwxyzabcdef ${three}`))],
	['centered', '#p{text-align:center}', p(each(five))],
	['at the end', '#p{text-align:end}', p(each(five))],
	['justified', '#p{text-align:justify}', p(each(five))],
	['inherited', '#p{width:auto}#q{width:24px}', p(`<div id=q>${each(five)}</div>`)],
	['nowrap after it', '#p{white-space:nowrap}', p(each(three))],
	['nowrap inside', '#n{white-space:nowrap}', p(`abc <span id=n>${each(three.slice(0, 16))}</span> ${each(three.slice(8), 'v')}`)],
	['padded elements', '#p span{padding:0 1px}', p(each(five))],
	['content widths', '#p{width:max-content;max-width:24px}', p(each(five))],
	['tall lines', '#p{line-height:2}#w4{line-height:4}', p(each(five))],
	['hyphenated words', '', p(each('abc-abcde abc abcd-abcdefg abcdefgh-abcd ab-abcd abcdefg'))],
	['soft hyphens', '', p('abc&shy;abcde abc abcd&shy;abcdefg abcdefgh&shy;abcd ab&shy;abcd abcdefg')],
	['words in one text', '', p(three)],
	['a last word of two elements', '', p(`a abcdefg abcdefg abcdefg abcdefgh abcdefgh a abcdefgh${at('a', 'abcdef')}`)],
	['tabs', '#p{white-space:pre-wrap;tab-size:4}', p(each('abcd\tabcd abcdefgh ab abcdefgh abcd abcdefg'))],
];

// Text beside floats and in columns, cells, items and generated content.
const f = '#p{width:20px}#f{float:left;width:6px;height:2px}';
const float = '<i id=f></i>';
const mixed: Case[] = [
	['long word beside it', f, p(`${float}${at('a', 'abcdefghijklmnopqr')} ${at('b', 'cd')}`)],
	['long word that splits', `${f}#p{overflow-wrap:break-word}`, p(`${float}${at('a', 'abcdefghijklmnopqr')} ${at('b', 'cd')}`)],
	['longer word that splits', `${f}#p{overflow-wrap:anywhere}`, p(`${float}${at('a', 'abcdefghijklmnopqrstuvwxyz')} ${at('b', 'cd')}`)],
	['word that splits after another', `${f}#p{overflow-wrap:anywhere}`, p(`${float}ab ${at('a', 'abcdefghijklmnopqrstuvwxyz')} ${at('b', 'cd')}`)],
	['break-all', `${f}#p{word-break:break-all}`, p(`${float}ab ${at('a', 'abcdefghijklmnopqrstuvwxyz')} ${at('b', 'cd')}`)],
	['ideographs', f, p(`${float}一二三四五六七八九十${at('b', 'cd')}`)],
	['br', f, p(`${float}ab<br>${at('a', 'cd')}<br>${at('b', 'ef')}`)],
	['br before the float', f, p(`${at('a', 'ab')}<br>${float}${at('b', 'ef')}`)],
	['tall lines', `${f}#p{line-height:3}`, p(`${float}${at('a', 'abcd')} ${at('b', 'abcdefghi')} ${at('c', 'abcd')}`)],
	['lines shorter than it', `${f}#p{line-height:.5}`, p(`${float}${at('a', 'abcd')} ${at('b', 'abcdefghi')} ${at('c', 'abcd')} ${at('d', 'abcd efgh')}`)],
	['indent', `${f}#p{text-indent:3px}`, p(`${float}${at('a', 'abcd')} ${at('b', 'abcdefghi')} ${at('c', 'abcd')}`)],
	['justified', `${f}#p{text-align:justify}`, p(`${float}${at('a', 'ab')} ${at('b', 'cd')} ${at('c', 'abcdefghijk')} ${at('d', 'ab')} ${at('e', 'abcdefghijklm')}`)],
	['centered', `${f}#p{text-align:center}`, p(`${float}${at('a', 'ab')} ${at('b', 'cd')} ${at('c', 'abcdefghijk')} ${at('d', 'ab')}`)],
	['tabs', `${f}#p{white-space:pre-wrap;tab-size:4}`, p(`${float}${at('a', 'ab')}\t${at('b', 'cd')}\t${at('c', 'e')}`)],
	['preserved spaces', `${f}#p{white-space:pre-wrap}`, p(`${float}${at('a', 'ab')}    ${at('b', 'cdefgh')}     ${at('c', 'e')}`)],
	['spaced letters', `${f}#p{letter-spacing:1px}`, p(`${float}${at('a', 'ab')} ${at('b', 'cdefg')} ${at('c', 'e')}`)],
	['soft hyphen', f, p(`${float}ab ${at('a', 'abcdef&shy;ghij')} ${at('b', 'cd')}`)],
	['balance beside a float', `${f}#p{text-wrap:balance}`, p(`${float}${each(five)}`)],
	['pretty', `${f}#p{text-wrap:pretty}`, p(`${float}${each(five)}`)],
	['float after a word, mid-line', f, p(`${at('a', 'abcde')} ${float}${at('b', 'cd')} ${at('c', 'abcdefghi')}`)],
	['float that splits a word', f, p(`ab ${at('a', 'abcde')}${float}${at('b', 'cdefghijk')} ${at('c', 'abcd')}`)],
	['float that does not fit', f, p(`${at('a', 'abcdefghi abcdefg')} ${float}${at('b', 'cd')} ${at('c', 'abcdefghi')}`)],
	['float in a padded element', `${f}#a{padding:0 2px}`, p(`ab <span id=a>${float}${at('b', 'cd')} abcdefghijk</span> ${at('c', 'abcdefghi')}`)],
	['float that starts a padded element', `${f}#a{padding:0 2px}`, p(`<span id=a>${float}${at('b', 'cd')} abcdefghijk</span> ${at('c', 'abcdefghi')}`)],
	['float in an element after a full line', f, p(`${at('a', 'abcdefghi abcdefgh')} <b id=d>${float}${at('b', 'cdefg')}</b> ${at('c', 'abcdefghi')}`)],
	['padded element beside it', `${f}#a{padding:0 2px;border-left:1px solid;border-right:1px solid}`, p(`${float}ab <span id=a>abcdef abcdef abcdefghi abcdef</span> ${at('c', 'abcd')}`)],
	['raised text beside it', `${f}#a{vertical-align:1px}`, p(`${float}ab ${at('a', 'cd')} ${at('b', 'abcdefghi')} ${at('c', 'abcd')}`)],
	['float in an empty element', f, p(`<b>${float}</b>${at('a', 'cd')} ${at('b', 'abcdefghi')} ${at('c', 'abcd')}`)],
	['max-content with a float and indent', `${f}#p{width:max-content;text-indent:2px}`, p(`${float}${at('a', 'cd')} ${at('b', 'abcdefghi')}<br>${at('c', 'abcd')}`)],
	['min-content with a float', `${f}#p{width:min-content}`, p(`${float}${at('a', 'cd')} ${at('b', 'abc-defghi')} ${at('c', '一二')}`)],
	['tall lines in columns', '#p{columns:2;width:30px;column-gap:0;line-height:3}', p(each('ab cd ef gh ij kl mn op qr st uv wx yz ab cd ef gh'))],
	['raised and padded text in columns', '#p{columns:2;width:30px;column-gap:0}#w3{vertical-align:2px;padding:1px}#w9{vertical-align:-1px}', p(each('ab cd ef gh ij kl mn op qr st uv wx yz ab cd ef gh'))],
	['one element over two columns', '#p{columns:2;width:30px;column-gap:0}', p(`${at('a', 'ab cd')} ${at('b', 'ef gh ij kl mn op qr st uv wx yz')} ${at('c', 'ab cd')}`)],
	['balanced text in columns', '#p{columns:2;width:40px;column-gap:0;text-wrap:balance}', p(each('ab cdefg ef ghi ij klmno'))],
	['br in columns', '#p{columns:2;width:40px;column-gap:0}', p(`${at('a', 'ab')}<br>${at('b', 'cd')}<br><br>${at('c', 'ef')}<br>${at('d', 'gh')}`)],
	['baseline of columns with tall lines', '#p{display:inline-block;columns:2;width:20px;column-gap:0;line-height:3}', `<div>x${p(each('ab cd ef gh ij kl'))}${at('z', 'y')}</div>`],
	['tall lines in cells', 'td{padding:0}table{border-spacing:0}#c{line-height:3}', `<table id=t><tr id=r><td id=c>${at('a', 'ab')}<td id=d>${at('b', 'cd')}<br>ef</table>`],
	['words that split in cells', 'td{padding:0}table{border-spacing:0;width:12px}#c{overflow-wrap:anywhere}', `<table id=t><tr id=r><td id=c>${at('a', 'abcdefghijk')}<td id=d>${at('b', 'cdefg')}</table>`],
	['br in anonymous cells', '#t{display:table}#c{display:table-cell}', `<div id=t>ab<br>${at('a', 'cd')}<div id=c>x</div></div>`],
	['words that split in flex items', '#p{display:flex;width:12px}#a{overflow-wrap:anywhere}', p(`<div id=a>abcdefghijkl</div><div id=b>cdefg</div>`)],
	['baselines of tall lines in a row', '#p{display:flex;align-items:baseline}#a{line-height:3}#b{line-height:2}', p(`<div id=a>ab</div><div id=b>cd<br>ef</div><div id=c>g</div>`)],
	['balanced grid items', '#p{display:grid;width:40px;grid-template-columns:1fr 2fr;text-wrap:balance}', p(`<div id=a>${each('ab cdefg ef ghi ij klmno')}</div><div id=b>${each('ab cdefg ef ghi ij klmno', 'v')}</div>`)],
	['padded ::before', '#p{width:20px}#p::before{content:"ab";padding:0 1px;margin-right:1px;border-left:1px solid}', p(`${at('a', 'cd')} ${at('b', 'abcdefghijk')} ${at('c', 'e')}`)],
	['::after with an escape for a newline', '#a::after{content:"x\\A y";white-space:pre}', p(`${at('a', 'cd')}${at('b', 'ab')}`)],
	['spaced ::before', '#p{letter-spacing:1px}#p::before{content:"ab"}', p(at('a', 'cd'))],
].map(([name, css, html]) => ['mixed', name!, css!, html!]);

export const cases: Case[] = [
	...mixed,
	['br', 'between words', '', p(`${at('a', 'ab')}<br>${at('b', 'cd')}`)],
	['br', 'at the end of a block', '', p(`${at('a', 'ab')}<br>`)],
	['br', 'before an empty span', '', p(`${at('a', 'ab')}<br>${at('b')}`)],
	['br', 'two in a row', '', p(`ab<br><br>${at('b', 'cd')}`)],
	['br', 'alone', '', `<div id=p><br></div><div id=q>x</div>`],
	['br', 'spaces around it', '#p{width:max-content}', p(`${at('a', 'ab')} <br> ${at('b', 'cd')}`)],
	['br', 'in nowrap and pre text', '#p{white-space:nowrap}#q{white-space:pre}', `${p(`ab<br>${at('a', 'cd ef')}`)}<div id=q>ab<br>${at('b', 'cd')}</div>`],
	['br', 'inside a span', 'span{padding:0 1px}', p(`x${at('a', 'ab<br>cd')}y`)],
	['br', 'text-align right', '#p{width:20px;text-align:right}', p(`${at('a', 'ab')}<br>${at('b', 'cdef')}`)],

	['breaking', 'after hyphens', ...lines(8, '', 'aaa-', 'bbbb-', 'cc', ' dd-1', '-', '-ee')],
	['breaking', 'not before a digit after a leading hyphen', ...lines(4, '', 'ab ', '-', '12', ' a1', '-', '2')],
	['breaking', 'accented letters after a hyphen', ...lines(6, '', 'peut-', 'être', ' et')],
	['breaking', 'between ideographs', ...lines(7, '', '一二', '三四', 'ab', '五六')],
	['breaking', 'closing punctuation stays with the word before', ...lines(6, '', '一二三', '。', '四五六', '」', '七')],
	['breaking', 'opening punctuation stays with the word after', ...lines(6, '', '一二', '「', '三四', '（', '五')],
	['breaking', 'kana and hangul', ...lines(5, '', 'あい', 'うっ', 'ー', '가각', '가')],
	['breaking', 'fullwidth punctuation', ...lines(6, '', '一二', '，', '三！', '四', '？', '五')],
	['breaking', 'soft hyphen', '#p{width:6px}', p(`ab&shy;${at('a', 'cdef&shy;gh')}&shy;${at('b', 'ij')}`)],
	['breaking', 'soft hyphen that needs one more cell', '#p{width:4px}', p(`abc&shy;d ${at('a', 'efgh')}&shy;${at('b', 'ij')}`)],
	['breaking', 'soft hyphen that a split word leaves no room for', '#p{width:3px;overflow-wrap:anywhere}', p(`${at('a', 'abc&shy;')}${at('b', 'de')}`)],
	['breaking', 'break-all before a hyphen', '#p{width:5px;word-break:break-all}', p(at('a', 'aaaab-cc'))],
	['breaking', 'soft hyphen at the end of a word', '#p{width:10px}', p(`abc ${at('a', 'abcdef&shy;')} cd`)],
	['breaking', 'zero-width space', '#p{width:4px}', p(`ab&#x200b;${at('a', 'cde')}&#x200b;${at('b', 'f')}`)],
	['breaking', 'no-break space and word joiner', ...lines(5, '', 'aa ', 'bb\u00a0', 'cc', ' 一', '\u2060', '二')],
	['breaking', 'wbr', '#p{width:4px}', p(`${at('a', 'abc')}<wbr>${at('b', 'def')}`)],
	['breaking', 'before an opening bracket', ...lines(5, '', 'f(x)', '(y)', '(z)', ' a?', 'b=c')],
	['breaking', 'newline between ideographs', '', p(`${at('a', '一\n二')}${at('b', '三')}`)],
	...['normal', 'break-word', 'anywhere'].flatMap((v): Case[] => [
		['overflow-wrap', v, `#p{width:5px;overflow-wrap:${v}}`, p(`ab ${at('a', 'cdefghijkl')} ${at('b', 'mn')}`)],
		['overflow-wrap', `${v}: min-content`, `#p{width:min-content;overflow-wrap:${v}}`, p(at('a', 'abc de'))],
	]),
	...['break-all', 'keep-all', 'break-word'].flatMap((v): Case[] => [
		['word-break', v, `#p{width:5px;word-break:${v}}`, p(`ab ${at('a', 'cdefghijkl')} ${at('b', '一二三四')} ${at('c', 'a, b')}`)],
		['word-break', `${v}: min-content`, `#p{width:min-content;word-break:${v}}`, p(at('a', 'abc 一二三'))],
	]),
	['line-break', 'anywhere', '#p{width:5px;line-break:anywhere}', p(`ab ${at('a', 'c.) (defg.')} ${at('b', 'mn')}`)],
	['overflow-wrap', 'in a nowrap span', '#p{width:5px;overflow-wrap:anywhere}#a{white-space:nowrap}', p(`ab ${at('a', 'cdefghijkl')} ${at('b', 'mnopqrs')}`)],
	['overflow-wrap', 'only one span', '#p{width:5px}#b{overflow-wrap:anywhere}', p(`${at('a', 'cdefghi')}${at('b', 'jklmnopqrst')}`)],

	...['pre', 'pre-wrap', 'pre-line', 'break-spaces', 'nowrap', 'normal'].flatMap((v): Case[] => [
		['white-space', v, `#p{width:6px;white-space:${v}}`, p(`  ${at('a', 'ab')}   ${at('b', 'cd')}     ${at('c', 'ef  ')}\n ${at('d', ' g ')}\n\n${at('e', 'h')}   `)],
		['white-space', `${v}: max-content`, `#p{width:max-content;white-space:${v}}`, p(` ${at('a', ' ab ')}   `)],
		['white-space', `${v}: min-content`, `#p{width:min-content;white-space:${v}}`, p(` ${at('a', ' ab ')}  cde `)],
		['white-space', `${v}: right`, `#p{width:9px;text-align:right;white-space:${v}}`, p(`  ${at('a', 'ab  ')}${at('b', 'cde ')} ${at('c', 'fgh')}  \n${at('d', 'x')}  `)],
		['white-space', `${v}: only spaces`, `#p{width:4px;white-space:${v}}`, `<div id=p>      </div><div id=q>x</div>`],
	]),
	['white-space', 'a pre span in normal text', '#a{white-space:pre}', p(`ab ${at('a', '  c  ')} ${at('b', 'd')}`)],
	['white-space', 'trailing space before a padded end', '#p{width:6px}#a{padding:0 1px}', p(`${at('a', 'ab cd ')}ef`)],
	['white-space', 'trailing newline in pre', '#p{white-space:pre}', p('ab\n')],

	['tabs', 'stops', '#p{white-space:pre;tab-size:4}', p(`${at('a', 'ab\t')}${at('b', 'c')}\t\t${at('c', 'd')}\n\t${at('d', 'e')}`)],
	['tabs', 'default size', '#p{white-space:pre-wrap}', p(`${at('a', 'ab\t')}${at('b', 'c')}`)],
	['tabs', 'length', '#p{white-space:pre;tab-size:3px}', p(`${at('a', 'ab\t')}${at('b', 'c')}\t${at('c', 'd')}`)],
	['tabs', 'size 0', '#p{white-space:pre;tab-size:0}', p(`${at('a', 'ab\t')}${at('b', 'c')}`)],
	['tabs', 'from the content edge, in a padded span', '#p{white-space:pre;tab-size:4;padding-left:3px}#a{padding-left:2px}', p(`${at('a', 'a\t')}${at('b', 'c')}`)],
	['tabs', 'collapse in normal text', '#p{tab-size:4}', p(`ab\t${at('a', 'c')}`)],
	['tabs', 'with letter spacing', '#p{white-space:pre;tab-size:2;letter-spacing:1px}', p(`${at('a', 'a\t')}${at('b', 'c')}`)],
	['tabs', 'spacing of the block sets the stops', '#p{white-space:pre;tab-size:3;letter-spacing:1px}#b{letter-spacing:2px;word-spacing:0}', p(`	a${at('b', '	a')}`)],
	['tabs', 'spacing of an element does not', '#p{white-space:pre}#b{word-spacing:1px}', p(`ab${at('b', 'c	a')}`)],
	['line-height', 'number times the font size', '#p{line-height:2;font-size:2px}i{display:inline-block;width:2px;height:1px}', p('x')],
	['tabs', 'wrap', '#p{white-space:pre-wrap;tab-size:4;width:6px}', p(`${at('a', 'ab\t')}${at('b', 'cde')}`)],

	...['1', '2', '3', '1.5', '0', '4px', '200%', 'normal'].map((v): Case => ['line-height', v, `#p{line-height:${v}}`, p(`ab<br>${at('a', 'cd')}`)]),
	['line-height', 'of a span', '#a{line-height:4}', p(`xx ${at('a', 'ab')} y<br>${at('b', 'z')}`)],
	['line-height', 'smaller in a span', '#p{line-height:3}#a{line-height:1}', p(`${at('a', 'ab')}<br>${at('b', 'z')}`)],
	['line-height', 'of an empty span', '#a{line-height:4}', p(`x${at('a')}<br>${at('b', 'z')}`)],
	['line-height', 'with an inline-block', '#p{line-height:3}i{display:inline-block;width:2px;height:4px}', p(`x<i id=i></i>${at('b', 'z')}`)],
	['line-height', 'of a span with no text', '#a{line-height:5}#b{line-height:1}', p(`x${at('a', at('b', 'yy'))}`)],

	['spacing', 'letter-spacing', '#p{letter-spacing:1px;width:9px}', p(`${at('a', 'abc')} ${at('b', 'de fg')}`)],
	['spacing', 'negative letter-spacing', '#p{letter-spacing:-.5px;width:8px}', p(`${at('a', 'abc')} ${at('b', 'de fghijklmnop')}`)],
	['spacing', 'word-spacing', '#p{word-spacing:2px;width:12px}', p(`${at('a', 'abc d')} ${at('b', 'e fghi')}`)],
	['spacing', 'on wide and combining characters', '#a{letter-spacing:2px}', p(`${at('a', '一二e\u0301f')}${at('b', 'x')}`)],
	['spacing', 'min-content', '#p{letter-spacing:1px;word-spacing:3px;width:min-content}', p('ab cde')],
	['spacing', 'max-content', '#p{letter-spacing:1px;word-spacing:3px;width:max-content}', p('ab cde ')],

	['text-indent', 'first line', '#p{width:8px;text-indent:3px}', p(`${at('a', 'ab')} ${at('b', 'cde')} ${at('c', 'fgh')}`)],
	['text-indent', 'percentage and right', '#p{width:20px;text-indent:25%;text-align:right}', p(at('a', 'abc'))],
	['text-indent', 'negative', '#p{width:8px;text-indent:-2px}', p(`${at('a', 'abcdefgh')} ${at('b', 'cde')}`)],
	['text-indent', 'max-content', '#p{width:max-content;text-indent:3px}', p(at('a', 'ab'))],
	['text-indent', 'min-content', '#p{width:min-content;text-indent:3px}', p(at('a', 'ab cde'))],
	['text-indent', 'after a block', '#p{text-indent:3px}', p(`${at('a', 'ab')}<div id=q>${at('c', 'c')}</div>${at('b', 'cd')}`)],
	['text-indent', 'after an empty block', '#p{text-indent:3px}', p(`<div></div>${at('b', 'cd')}`)],
	['text-indent', 'in an inline-block', '#p{text-indent:3px}i{display:inline-block}', p(`<i id=i>${at('a', 'ab')}</i>`)],

	['text-align', 'justify', '#p{width:11px;text-align:justify}', p(`${at('a', 'ab')} ${at('b', 'cd')} ${at('c', 'e')} ${at('d', 'fgh')} ${at('e', 'ij')} k`)],
	['text-align', 'justify stops at a forced break', '#p{width:12px;text-align:justify}', p(`${at('a', 'ab')} ${at('b', 'cd')}<br>${at('c', 'e')} ${at('d', 'f')}`)],
	['text-align', 'justify between ideographs', '#p{width:7px;text-align:justify}', p(`${at('a', '一')}${at('b', '二')}${at('c', '三')}${at('d', '四')}${at('e', '五')}`)],
	['text-align', 'justify wide and narrow', '#p{width:9px;text-align:justify}', p(`${at('a', '一')}${at('b', 'ab')}${at('c', '二')} ${at('d', '四')}${at('e', '五')}`)],
	['text-align', 'justify pre-wrap', '#p{width:9px;text-align:justify;white-space:pre-wrap}', p(`${at('a', 'ab')} ${at('b', 'c')}  ${at('c', 'd')} ${at('d', 'efgh')}`)],
	['text-align', 'justify past padding and boxes', '#p{width:14px;text-align:justify}#b{padding:0 1px}i{display:inline-block;width:2px}', p(`${at('a', 'ab')} ${at('b', 'c d')} <i id=i></i> ${at('c', 'efghijkl')}`)],
	...['right', 'center', 'justify', 'left'].map((v): Case => ['text-align-last', v, `#p{width:10px;text-align:justify;text-align-last:${v}}`, p(`${at('a', 'ab')} ${at('b', 'cde')} ${at('c', 'fg')} ${at('d', 'hi')}`)]),

	['edges', 'padding, border and margin', '#a{padding:1px 2px;border:1px solid;margin:3px 1px}', p(`x${at('a', 'ab')}${at('b', 'y')}<br>${at('c', 'z')}`)],
	['edges', 'across lines', '#p{width:8px}#a{padding:0 2px;border-left:1px solid;margin-right:1px}', p(`x ${at('a', 'ab cd ef gh')}${at('b', 'y')}`)],
	['edges', 'the opening edge goes to the next line', '#p{width:6px}#a{padding:0 1px}', p(`abc ${at('a', 'de')} ${at('b', 'f')}`)],
	['edges', 'the closing edge takes its word along', '#p{width:6px}#a{padding:0 2px}', p(`${at('a', 'a bcd')} ${at('b', 'f')}`)],
	['edges', 'nested', '#a{padding-left:1px}#b{border:1px solid;padding:0 1px}#c{margin:0 2px}', p(at('a', `x${at('b', `y${at('c', 'z')}`)}`) + at('d', 'w'))],
	['edges', 'an empty element', '#a{padding:0 1px}', p(`x${at('a')}${at('b', 'y')}`)],
	['edges', 'only an empty element', '#a{padding:0 1px}', `${p(at('a'))}<div id=q>x</div>`],
	['edges', 'only an empty element with no edges', '', `${p('<span></span>')}<div id=q>x</div>`],
	['edges', 'only vertical padding', 'span{padding:1px 0}', `${p('<span></span>')}<div id=q>x</div>`],
	['edges', 'an empty element after a wrap', '#p{width:4px}', p(`abcd ${at('a')} ${at('b', 'e')}`)],
	['edges', 'percentages', '#p{width:20px}#a{padding:0 10%;margin-left:5%}', p(`x${at('a', 'y')}`)],
	['edges', 'negative margins', '#a{margin:0 -1px}', p(`xyz${at('a', 'ab')}${at('b', 'c')}`)],
	['edges', 'min-content', '#p{width:min-content}#a{padding:0 1px}', p(`x ${at('a', 'ab c')}`)],
	['edges', 'max-content', '#p{width:max-content}#a{padding:0 1px}', p(`x ${at('a', 'ab c')}`)],
	['edges', 'a block inside', '#a{padding:0 1px;border:1px solid}', p(`x${at('a', 'ab<div id=q>q</div>cd')}${at('b', 'y')}`)],
	['edges', 'a block first inside', '#a{padding:0 1px}', p(at('a', '<div id=q>q</div>cd'))],
	['edges', 'around an inline-block', '#a{padding:0 1px}i{display:inline-block;width:2px;height:3px}', p(`x${at('a', '<i id=i></i>')}${at('b', 'y')}`)],
	['edges', 'around another element with edges', '#b{border:1px solid}', p(`x${at('a', `y${at('b', 'z')}`)}`)],
	...['ab abcdefg ab', 'ab abcdefg ab<br>c', 'x<b id=b>ab cd</b> abc a', '<b id=b style="padding-left:1px">abcdef ab</b>', 'ab abcd ab</span> <span>', 'ab abcd ab</span><i style="display:inline-block">x</i><span>', 'ab abcd ab</span>一<span>', '<b id=b>abcd </b>xy', 'abcd<b id=b>efg ab</b>'].map((t): Case => ['edges', `closing edges in the min-content width: ${t}`, '#p{width:min-content}#a{padding-right:3px}', p(`x ${at('a', t)}`)]),
	['edges', 'a box then a break, sized by content', '#p{width:max-content}#a{display:inline-block}', p(`${at('a', 'x')}<br>`)],
	['edges', 'emergency breaks', '#p{width:4px;overflow-wrap:anywhere}#a{padding:0 1px}', p(`abc${at('a', 'defgh')}${at('b', 'ij')}`)],

	...['1px', '-2px', '50%', 'middle', 'text-top', 'text-bottom', 'sub', 'super', 'top', 'bottom'].flatMap((v): Case[] => [
		['vertical-align', `${v} on text`, `#a{vertical-align:${v};line-height:3}`, p(`x${at('a', `y${at('b', 'z')}`)}${at('c', 'w')}`)],
		['vertical-align', `${v} on a box`, `#a{vertical-align:${v};display:inline-block;width:2px;height:3px}`, p(`x${at('a')}${at('c', 'w')}`)],
	]),
	['vertical-align', 'middle around taller text', '#a{vertical-align:middle;line-height:0}#b{line-height:1}', p(`x${at('a', `y${at('b', 'z')}`)}`)],
	['justify', 'break-spaces', '#p{width:20px;text-align:justify;white-space:break-spaces}', p(`${at('a', 'abcdef, abcdef')} abcdef`)],
	['text-align', 'inherited text-align-last under text-align', '#p{width:20px;text-align-last:left}#a{text-align:right}', p('<div id=a><span id=b>ab</span></div>')],
	['br', 'after an element that ends in one', '', p(`${at('a', 'x<br>')}<br>${at('b', 'y')}`)],
	['white-space', 'break-spaces after a box', '#p{width:4px;white-space:break-spaces}#a{display:inline-block;width:4px}', p(`${at('a', 'x')} ${at('b', 'y')}`)],
	['breaking', 'break-all after a combining mark', '#p{width:4px;word-break:break-all}', p(at('a', 'xxxe\u0301cd'))],
	['white-space', 'preserved spaces between flex items', '#p{white-space:pre;display:flex}', p(` ${at('a', 'x')} \n ${at('b', ' ')} y`)],
	['br', 'at the end of a padded element', '#a{padding:0 2px}', p(`x${at('a', 'yz<br>')} ${at('b', 'w')}`)],
	['white-space', 'collapsible space after a preserved one', '#a{white-space:pre-wrap}#p{width:max-content}', p(`x${at('b', `${at('a', 'yz ')} `)} `)],
	['white-space', 'collapsible space after a preserved one, at the right', '#a{white-space:pre-wrap}#p{width:10px;text-align:right}', p(`x${at('b', `${at('a', 'yz ')} `)} `)],
	['white-space', 'collapsible space after a preserved one, wrapped at the right', '#p{width:10px;text-align:right}#a{white-space:pre-wrap}', p(`${at('a', 'abcd. ')} abcdef`)],
	['br', 'after wide characters at the right', '#p{width:12px;text-align:right}', p(`abc${at('a', '「一二」、<br>')}`)],
	['edges', 'content width of padded text with tabs', '#p{width:min-content}#a{padding:0 2px;white-space:pre-wrap}', p(at('a', 'd\tabcdefabcdef\tabcde,'))],
	['white-space', 'collapsible space after preserved ones that overflow, at the right', '#p{width:4px;text-align:right}#b{white-space:pre-wrap}', p(`${at('a', 'X X')}${at('b', '     ')}  XXXX`)],
	['white-space', 'preserved space after a wide box', '#p{width:7px;white-space:pre-wrap}i{display:inline-block;width:10px;height:1px}', p('<i></i> <br>')],
	['hyphens', 'soft hyphen after a full line', '#p{width:3px;overflow-wrap:break-word;hyphens:none}', p('def&shy;abcdef')],
	['hyphens', 'soft hyphen with letter-spacing', '#p{width:12px;letter-spacing:1px}', p(`abc${at('a', 'def&shy;abc')} abc`)],
	['edges', 'edge after a space of its own', '#p{width:14px;white-space:pre-wrap}#a{padding:0 1px}', p(at('a', `abcd abcd${at('b', 'abc')} `))],
	['edges', 'closing edge after the last space', '#p{width:9px}#a{padding:0 2px}', p(`ab ${at('a', 'fgh ')}`)],
	['edges', 'closing edge after a space', '#p{width:9px}#a{padding:0 2px}', p(`ab ${at('a', 'fgh ')}x`)],
	['breaking', 'wrapping text inside nowrap', '#p{width:15px;white-space:nowrap}#a{white-space:normal}', p(`abcdab${at('a', 'abcdef a')} abcdefghijk`)],
	['breaking', 'space after nowrap text ending in one', '#p{width:6px}#a{white-space:nowrap}', p(`${at('a', 'ab c ')} ${at('b', 'def')}`)],
	['breaking', 'text after a word that splits', '#p{width:8px}#a{overflow-wrap:anywhere}', p(`${at('a', 'abcde.')}bcde fg`)],
	['breaking', 'nowrap text after a word that splits', '#p{width:5px;overflow-wrap:anywhere}#a{white-space:nowrap}', p(`abc${at('a', 'def')}`)],
	['breaking', 'a word split before a hyphen and a digit', '#p{width:3px;overflow-wrap:anywhere}', p(`def${at('a', '-1abc')}`)],
	['edges', 'edge before a space', '#p{width:6px}#a{padding-left:2px}', p(`abcde${at('a', ' cd')}`)],
	['vertical-align', 'nested', '#a{vertical-align:1px}#b{vertical-align:2px}i{display:inline-block;width:1px;height:2px;vertical-align:-1px}', p(`x${at('a', `y${at('b', 'z<i id=i></i>')}`)}`)],

	...['none', 'manual', 'auto'].map((v): Case => ['hyphens', v, `#p{width:6px;hyphens:${v}}`, p(`ab ${at('a', 'cd&shy;efgh')} ${at('b', 'ij')}`)]),

	...['balance', 'pretty', 'stable'].flatMap((v) =>
		wrapped.map(([name, css, html]): Case => [`text-wrap: ${v}`, name, `#p{width:24px;text-wrap:${v}}${css}`, `<div id=root>${html}</div>`])),

	['text-wrap', 'balanced tabs', '#p{width:23px;text-wrap:balance;white-space:pre-wrap;tab-size:4}', p(each('a\tab a abc a\ta\tabcdea'))],
	['text-wrap', 'balanced break-spaces', '#p{width:24px;text-wrap:balance;white-space:break-spaces}', p(each(five))],
	['text-wrap', 'pretty break-spaces', '#p{width:24px;text-wrap:pretty;white-space:break-spaces}', p(each(five))],
	['text-wrap', 'balanced last word of two elements', '#p{width:17px;text-wrap:balance}', p(`abcde abcdefgh a${at('a', 'abcdefg')} `)],
	['text-wrap', 'pretty, a box after a letter', 'i{display:inline-block;width:6px;height:1px}#p{width:25px;text-wrap:pretty}', p('abcdefcdef 「一二」、 abab cdef?abcdef-ba-a<i id=a></i><br>')],
	['edges', 'content width of padded text that breaks anywhere', '#p{width:min-content;overflow-wrap:anywhere}#a{padding:0 2px}', p(`${at('a', 'abcde 「一二」、 a, a.')} abcde`)],
	['text-wrap', 'balanced soft hyphens', '#p{width:20px;text-wrap:balance}', p(each('abcdef ab&shy;a abcd a abcd'))],
	['text-wrap', 'balanced nowrap', '#p{width:21px;text-wrap:balance}#n{white-space:nowrap}', p(`<span id=n>abcd abc</span> abcde ab abcdef${at('a', 'abcdefgh')}`)],
	['text-wrap', 'balanced closing edges', '#p{width:23px;text-wrap:balance}#w5{padding-right:1px}#w6{padding-right:3px}#w7{padding-right:2px}', p(each('abcd a abcdef abc abcdef a abcdefg ab'))],
	['text-wrap', 'pretty, three words', '#p{width:10px;text-wrap:pretty}', p(each('abcdef ab a'))],
	['text-wrap', 'pretty, four words', '#p{width:10px;text-wrap:pretty}', p(each('abcde a ab a'))],

	['relative', 'offsets', '#a{position:relative;left:2px;top:1px}', p(`x${at('a', `y${at('b', 'z')}`)}${at('c', 'w')}`)],
	['relative', 'percentages, nested', '#p{width:20px}#a{position:relative;left:10%}#b{position:relative;right:1px}', p(at('a', `y${at('b', 'z')}`))],
	['relative', 'with an inline-block', '#a{position:relative;top:1px}i{display:inline-block;width:2px;height:2px}', p(`x${at('a', '<i id=i></i>y')}`)],
	['relative', 'an absolute child', '#a{position:relative;padding:0 1px}#b{position:absolute;left:0;top:1px;width:3px;height:1px}', p(`xx${at('a', `y${at('b')}`)}`)],

	['out of flow', 'after a space at a wrap', '#p{width:4px}#a{position:absolute}', p(`abcd ${at('a', 'x')}${at('b', 'ef')}`)],
	['out of flow', 'before a space at a wrap', '#p{width:4px}#a{position:absolute}', p(`abcd${at('a', 'x')} ${at('b', 'ef')}`)],
	['out of flow', 'after a break', '#a{position:absolute}', `${p(`ab<br>${at('a', 'x')}`)}<div id=q>x</div>`],
	['combining', 'marks stay with their letter', '#p{width:2px;overflow-wrap:anywhere}', p(`${at('a', 'ae\u0301')}${at('b', 'i\u0301\u0302o')}`)],
];

export const gaps = new Set([
	// Chrome balances these by the narrowest width that keeps the number of lines.
	'balance beside a float',
	// An inline element on a line that holds nothing has no box here, and an empty one in Chrome.
	'before an empty span',
	// An inline element doesn't contain its absolutely positioned descendants.
	'an absolute child',
	// Chrome measures an element with no background or edges by its contents, borders included.
	'around another element with edges',
	// Chrome aligns an element's contents along with it.
	'middle around taller text',
	// Chrome can break before an element that starts with a space, once the line is full.
	'edge before a space',
	// Chrome looks for a place to break when text that wraps overflows, not when text that doesn't wrap does.
	'wrapping text inside nowrap',
	// A soft hyphen that ends a word needs room for its hyphen in Chrome.
	'soft hyphen at the end of a word',
	// text-align is a shorthand here, as the spec has it, and resets text-align-last.
	'inherited text-align-last under text-align',
	// Chrome's break-all doesn't break after a combining mark.
	'break-all after a combining mark',
	// Chrome forgets what came before the line when it looks for a break in a number after a hyphen.
	'a word split before a hyphen and a digit',
	// Text aligned to its line's top or bottom stays on the baseline.
	'top on text', 'bottom on text',
	// A preserved space that ends a line goes to a new one in Chrome after a box too wide for the line.
	'preserved space after a wide box',
	// Chrome wants room for a space of its own and the edge after it.
	'edge after a space of its own',
	// Chrome adds an element's closing edges to its widest word here too.
	'content width of padded text that breaks anywhere',
	// With hyphens: none, a soft hyphen after a word that fills its line takes a line in Chrome.
	'soft hyphen after a full line',
	// Chrome balances these by the narrowest width that keeps the number of lines, and doesn't make them pretty.
	'balanced tabs', 'balanced break-spaces', 'pretty break-spaces',
	// Chrome weighs these in ways of its own when it balances.
	'balanced soft hyphens', 'balanced nowrap', 'balanced closing edges', 'pretty, a box after a letter',
]);

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 104729;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <T>(...v: T[]): T => v[r(v.length)]!;
	const some = (p: number, v: string) => (r(100) < p ? v : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		const word = () => {
			const w = 'abcdefghijkl'.slice(0, 1 + r(r(5) ? 6 : 12));
			return pick(w, w, w, w, `${w}-${w}`, `${w}, ${w}.`, `(${w})`, '一二三四五'.slice(0, 1 + r(5)), `「${'一二三'.slice(0, 1 + r(3))}」、`, `${w}一${w}`, `${w}&shy;${w}`, `${w}&nbsp;${w}`, `${w}&#x200b;${w}`, `e\u0301${w}`, '가각', `${w}?${w}-b`);
		};
		const words = () => Array.from({ length: 1 + r(4) }, word).join(pick(' ', ' ', ' ', '  ', '\n', '\t'));
		// Inherited properties, for blocks and inline elements alike.
		const text = (fixed = false) => [
			some(fixed ? 0 : 12, `white-space:${pick('pre', 'pre-wrap', 'pre-line', 'nowrap', 'normal', 'break-spaces')};`),
			some(5, 'hyphens:none;'),
			some(8, `overflow-wrap:${pick('anywhere', 'break-word', 'normal')};`),
			some(8, `word-break:${pick('break-all', 'keep-all', 'break-word', 'normal')};`),
			some(8, `letter-spacing:${pick('1px', '2px', '.5px', '0')};`),
			some(8, `word-spacing:${pick('1px', '3px')};`),
			some(8, `line-height:${pick('1', '2', '3', '1.5', '4px', '0')};`),
			some(8, `tab-size:${pick('2', '4', '3px')};`),
		].join('');
		// Chrome breaks elsewhere when text that wraps is inside text that doesn't, or the reverse in text whose words split.
		const unwrapped = (style: string) => /white-space:(pre|nowrap);|anywhere|break-word/.test(style);
		const inline = (depth: number, fixed: boolean): string => {
			const n = `n${id++}`;
			const kids = () => Array.from({ length: r(3) }, () => inline(depth + 1, fixed)).join(pick(' ', '', '<br>'));
			if (depth < 3 && r(6) === 0) {
				const style = `display:inline-block;${some(40, `width:${3 + r(12)}px;`)}${some(20, 'padding:1px;')}${text(fixed)}`;
				fixed ||= unwrapped(style);
				return `<span id=${n} style="${style}">${words()}${kids()}</span>`;
			}
			const style = `${some(30, `padding:${r(2)}px ${r(3)}px;`)}${some(15, 'border:1px solid;')}${some(15, `margin:0 ${r(3)}px 0 ${r(3)}px;`)}${some(8, `vertical-align:${pick('1px', '-1px', '.5px', '50%')};`)}${some(8, `position:relative;left:${r(3)}px;top:1px;`)}${text(fixed)}`;
			fixed ||= unwrapped(style);
			return `<span id=${n} style="${style}">${word()}${some(60, ` ${words()}`)}${depth < 3 ? kids() : ''}${some(10, ' ')}</span>`;
		};
		const block = (depth: number, fixed: boolean): string => {
			const style = `${some(40, `width:${5 + r(25)}px;`)}${some(15, 'width:min-content;')}${some(15, 'width:max-content;')}${some(25, `text-wrap:${pick('balance', 'pretty', 'stable')};`)}${some(15, `text-indent:${pick('2px', '10%', '-1px')};`)}${some(25, `text-align:${pick('right', 'center', 'justify', 'justify')};`)}${text(fixed)}`;
			fixed ||= unwrapped(style);
			const id_ = `b${id++}`;
			if (depth < 2 && r(5) === 0) return `<div id=${id_} style="${some(50, 'display:flex;')}${style}">${block(depth + 1, fixed)}${block(depth + 1, fixed)}</div>`;
			let html = `<div id=${id_} style="${style}${some(8, `text-align-last:${pick('right', 'justify', 'left')};`)}">${some(50, words())}${Array.from({ length: 1 + r(4) }, () => inline(0, fixed)).join(pick(' ', ' ', '', '<br>', ' <br> '))}${some(50, words())}${some(10, '<br>')}</div>`;
			// Chrome's break-all doesn't break after a combining mark.
			if (/break-all/.test(html)) html = html.replaceAll('\u0301', '');
			// In lines too short for a letter and its hyphen, Chrome gives the hyphen a line. And next to preserved spaces that
			// justify, a hyphen that doesn't fit adds a gap.
			if (/min-content|break-spaces|hyphens:none|letter-spacing/.test(html)) html = html.replaceAll('&shy;', '');
			// Nor do tabs count alike in content widths.
			return /min-content/.test(html) ? html.replaceAll('\t', ' ') : html;
		};
		// Chrome wants room for a space that is an element's last child and the edge after it.
		let html = block(0, false).replaceAll('</span> </span>', '</span></span>');
		const opening = (h: string) => h.replace(/padding:(\d)px [12]px/g, 'padding:$1px 0 $1px 1px').replace(/margin:0 [12]px/g, 'margin:0 0').replaceAll('border:1px solid', 'border-left:1px solid');
		// See the gaps for what is left out here: closing edges, which Chrome's content widths and text-wrap count in ways of
		// their own, what else text-wrap does, and a preserved space after a wide box.
		if (/min-content/.test(html)) html = opening(html);
		if (/text-wrap:[bp]/.test(html)) {
			html = opening(html).replaceAll('&shy;', '').replaceAll('\t', ' ').replace(/white-space:(nowrap|pre|break-spaces);/g, '');
			html = html.replace(/([^ >])(<span id=n\d+ style="display:inline-block)/g, '$1 $2');
		}
		if (/pre-wrap|break-spaces/.test(html)) html = html.replaceAll('</span> <br>', '</span><br>');
		// Tabs count for less when Chrome justifies a line.
		if (/justify/.test(html)) html = html.replaceAll('\t', ' ');
		// Chrome rounds a flex item's width to 1/64px.
		if (/display:flex/.test(html)) html = html.replaceAll(':.5px', ':1px');
		return ['generated', `#${seed}.${k}`, 'span{background:#eee}', `<div id=root style="width:${8 + r(40)}px">${html}</div>`];
	});
}
