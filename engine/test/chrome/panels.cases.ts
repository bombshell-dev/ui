// What terminal interfaces are made of: bordered panels, padding, gaps, and text that wraps or overflows.
import type { Case } from './case.ts';

const css = '.row{display:flex}.col{display:flex;flex-direction:column}.line{border:1px solid}';
const long = 'the quick brown fox jumps over the lazy dog and runs away';
const at = (name: string, html: string, more = ''): Case => ['panels', name, css + more, html];

export const cases: Case[] = [
	at('bordered panel', '<div id=p class="col line"><div id=a>Title</div><div id=b>Body text</div></div>'),
	at('bordered panel as wide as its content', '<div id=r class=row><div id=p class="col line"><div id=a>Title</div><div id=b>Body text</div></div></div>'),
	at('nested borders', '<div id=p class="col line"><div id=a class="row line"><div id=b class=line>one</div><div id=c class=line>two</div></div></div>'),
	...['top', 'right', 'bottom', 'left'].map((side) => at(`no ${side} border`, `<div id=r class=row><div id=p class="col line" style="border-${side}:0"><div id=a>text</div></div><div id=q>x</div></div>`)),
	at('padding and gap in a row', '<div id=p class="row line" style="padding:1px 2px;gap:3px"><div id=a>one</div><div id=b>two</div><div id=c>three</div></div>'),
	at('padding and gap in a column', '<div id=p class="col line" style="padding:1px 2px;gap:2px"><div id=a>one</div><div id=b>two</div><div id=c>three</div></div>'),
	at('mixed units', '<div id=p class=row style="width:50%;padding:1px 2em;gap:.5em"><div id=a style="width:calc(25% + 2em)">one</div><div id=b style="flex:1;height:50vh">two</div></div>'),
	at('ch is the width of a cell', '<div id=p class=row><div id=a style="width:4ch">one</div><div id=b>two</div></div>'),
	at('wrapped text', `<div id=p class="row line" style="width:24px"><div id=a>${long}</div></div>`),
	at('wrapped text beside a fixed column', `<div id=p class="row line" style="width:30px"><div id=a style="width:8px;flex-shrink:0">label</div><div id=b>${long}</div></div>`),
	at('newlines in pre-line text', '<div id=p class=col><div id=a style="white-space:pre-line">one\ntwo\nthree</div><div id=b>after</div></div>'),
	at('newlines collapse', '<div id=p class=col><div id=a>one\ntwo\nthree</div><div id=b>after</div></div>'),
	at('overflowing row shrinks by basis', '<div id=p class=row style="width:20px"><div id=a style="width:20px">a</div><div id=b style="width:10px">b</div><div id=c>unbreakable</div></div>'),
	at('overflowing column', '<div id=p class=col style="height:4px"><div id=a style="height:4px">a</div><div id=b style="height:4px">b</div><div id=c>c</div></div>'),
	at('whitespace between elements', '<div id=p class=row>\n  <div id=a>one</div>\n  <div id=b>two</div>\n</div>'),
	at('empty bordered box', '<div id=p class=col><div id=a class=line></div><div id=b>after</div></div>'),
	at('empty bordered box in a row', '<div id=p class=row><div id=a class=line></div><div id=b>after</div></div>'),
	at('header, scrolling body and footer', `<div id=p class=col style="height:12px"><div id=a>head</div><div id=b style="flex:1;overflow:hidden"><div id=c style="height:30px">x</div></div><div id=d class=line>foot</div></div>`),
	at('sidebar and main', `<div id=p class=row style="height:10px"><div id=a style="width:16px;border-right:1px solid">nav</div><div id=b style="flex:1;padding:0 1px">${long} ${long}</div></div>`),
];

export const gaps = new Set(['ch is the width of a cell']);
