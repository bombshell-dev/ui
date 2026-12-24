// Tables: anonymous boxes, column widths, spans, spacing, row heights, captions and columns, and tables in lines and
// flex containers.
import type { Case } from './case.ts';

const T = 'p{margin:0}table{border-spacing:0;font-weight:400}td,th{padding:0;vertical-align:baseline;text-align:start;font-weight:400}caption{text-align:start}';
const D = '.tab{display:table}.itab{display:inline-table}.grp{display:table-row-group}.head{display:table-header-group}.foot{display:table-footer-group}.row{display:table-row}.cell{display:table-cell}.cap{display:table-caption}.col{display:table-column}.cols{display:table-column-group}';

// Rows of text cells: "a b|c" is a row of two.
const table = (attrs: string, ...rows: string[]) => {
	let n = 0;
	return `<table id=t ${attrs}>${rows.map((r, i) => `<tr id=r${i}>${r.split('|').map((c) => `<td id=c${n++}${c.startsWith('[') ? ` ${c.slice(1).replace(']', '>')}` : `>${c}`}</td>`).join('')}</tr>`).join('')}</table>`;
};

// A row of cells with these styles, each with a line of text.
const aligned = (...styles: string[]) => `<table id=t><tr id=r>${styles.map((s, i) => `<td id=c${i} style="${s}"><div id=d${i}>x</div></td>`).join('')}</tr></table>`;

const C = `${T}table{border-collapse:collapse}`;
const B = 'style="border:2px solid"';
const O = 'style="border:1px solid"';

export const gaps = new Set([
	'cells in a span share the line',
	'collapsed column',
	'hidden border',
	'top border of a col',
	// Chrome mixes up the right edge of a row and the left edge of the next, so this table grows on both sides.
	'left border in the second row',
	'overlapping cells',
	'table split between columns',
]);

export const cases: Case[] = [
	['mixed', 'table beside a float', `${T}#f{float:left;width:30px;height:2px}`, `<div id=f></div>${table('', 'aa|bbb', 'c|d')}<div id=z>after</div>`],
	['mixed', 'wide table beside a float', `${T}#f{float:left;width:60px;height:2px}`, `<div id=f></div>${table('', 'aaaaaaaaaaaa bbb|cccccccccccccccc', 'c|d')}<div id=z>after</div>`],
	['mixed', 'table with a width beside a float', `${T}#f{float:right;width:30px;height:2px}#t{width:60px}`, `<div id=f></div>${table('', 'aa|b')}<div id=z>after</div>`],
	['mixed', 'floating tables', `${T}table{float:left}`, `<table id=a><tr><td id=b>one two</table><table id=c><tr><td id=d>three</table><div id=z>after them</div>`],
	['mixed', 'floats in cells', `${T}#a{float:left;width:8px;height:3px}#b{float:right;width:6px;height:2px}`, '<table id=t style="width:40px"><tr id=r><td id=c><div id=a></div><div id=d>text beside it</div><td id=e><div id=b></div>xx<tr id=s><td id=f>y<td id=g>z</table>'],
	['mixed', 'floating cell', `${D}#a{float:left}`, '<div id=t class=tab><div id=r class=row><div id=a class=cell>aa</div><div id=b class=cell>bbb</div></div></div>'],
	['mixed', 'clearfix', '#p::before,#p::after{content:"";display:table;clear:both}#a{float:left;width:10px;height:3px}', '<div id=p><div id=a></div>b</div><div id=z>after</div>'],
	['mixed', 'pseudo-elements as cells', `${D}#r::before{content:"x: ";display:table-cell}#r::after{content:"end";display:table-cell}`, '<div id=t class=tab><div id=r class=row><div id=a class=cell>aa</div></div><div id=s class=row><div id=b class=cell>bbbbb</div><div id=c class=cell>c</div></div></div>'],
	['mixed', 'pseudo-element as a table with text', '#a::before{content:"one two";display:table}', '<div id=a>aa</div><div id=z>z</div>'],
	['mixed', 'text pseudo-elements in a table and a row', `${D}#t::before,#r::after{content:"xx"}`, '<div id=t class=tab><div id=r class=row><div id=a class=cell>aa</div></div></div>'],
	['mixed', 'table as a grid item', `${T}#p{display:grid;grid-template-columns:40px 1fr;gap:1px}`, `<div id=p>${table('', 'aa|b', 'c|dd')}<div id=x>x</div></div>`],
	['mixed', 'grid and flex in cells', `${T}#g{display:grid;grid-template-columns:auto auto;gap:1px}#f{display:flex;flex-wrap:wrap;gap:1px}`, '<table id=t><tr id=r><td id=c><div id=g><div id=a>aa</div><div id=b>b</div><div id=d>c</div></div><td id=e><div id=f><div id=h>hh</div><div id=i>iii</div></div></table>'],
	['mixed', 'table in a wrapping flex container', `${T}#p{display:flex;flex-wrap:wrap;gap:1px}#x{width:50px;height:2px}`, `<div id=p><div id=x></div>${table('', 'aaaa bbbb|cccc dddd', 'c|d')}<div id=y>y</div></div>`],
	['mixed', 'columns in a cell', `${T}#c{width:40px}#m{columns:2;column-gap:2px}`, '<table id=t><tr id=r><td id=c><div id=m><div id=a style="height:2px"></div><div id=b style="height:2px"></div></div><td id=d>x</table>'],
	['mixed', 'whole table in a column', `${T}#p{columns:2;column-gap:0;height:6px;column-fill:auto}`, `<div id=p><div id=a style="height:1px"></div>${table('', 'aa|b', 'c|dd')}<div id=z style="height:2px"></div></div>`],
	['mixed', 'table split between columns', `${T}#p{columns:2;column-gap:0;height:2px;column-fill:auto}`, `<div id=p><div id=a style="height:1px"></div>${table('', 'aa|b', 'c|dd')}<div id=z style="height:2px"></div></div>`],
	['mixed', 'relative rows and cells', `${T}#r1{position:relative;top:1px}#c1{position:relative;left:3px}`, `${table('', 'aa|b', 'c|dd', 'e|f')}<div id=z>after</div>`],
	['mixed', 'inline table with a relative first row', `${T}table{display:inline-table}#r0{position:relative;top:2px}`, `<div id=p>x${table('', 'aa|b', 'c|dd')}y</div>`],
	['mixed', 'aspect-ratio in cells', `${T}#a{height:4px;aspect-ratio:3/1}#b{width:12px;aspect-ratio:4/1}`, '<table id=t><tr id=r><td id=c><div id=a></div><td id=d><div id=b></div></table>'],
	['mixed', 'rows that span, moved by what is above', `${T}#p{display:flex;flex-direction:column;justify-content:center;height:12px}`, `<div id=p>${table('', '[rowspan=2]aa|b|c', 'd|[rowspan=3]ee', 'f|g', 'h|i')}</div>`],
	['boxes', 'rows and cells', D, '<div id=t class=tab><div id=r class=row><div id=a class=cell>one</div><div id=b class=cell>two three</div></div><div id=s class=row><div id=c class=cell>four five</div><div id=d class=cell>x</div></div></div>'],
	['boxes', 'header first, footer last', D, '<div id=t class=tab><div id=f class=foot><div class=row><div id=a class=cell>foot</div></div></div><div id=g class=grp><div class=row><div id=b class=cell>body</div></div></div><div id=h class=head><div class=row><div id=c class=cell>head</div></div></div><div id=i class=head><div class=row><div id=d class=cell>head 2</div></div></div><div id=j class=foot><div class=row><div id=e class=cell>foot 2</div></div></div></div>'],
	['boxes', 'cells with no row', D, '<div id=p>x<div id=a class=cell>one</div> <div id=b class=cell>two</div>y<div id=c class=cell>three</div></div>'],
	['boxes', 'row with no table', D, '<div id=p><div id=r class=row><div id=a class=cell>one</div></div><div id=s class=row><div id=b class=cell>two</div></div><div id=q>z</div></div>'],
	['boxes', 'text in a table', D, '<div id=t class=tab>one <span id=s>two</span><div id=r class=row><div id=a class=cell>a</div></div>three</div>'],
	['boxes', 'text in a row', D, '<div id=t class=tab><div id=r class=row>one <span id=s>two</span><div id=a class=cell>a</div>three<div id=b>four</div></div></div>'],
	['boxes', 'blocks in a table', D, '<div id=t class=tab><div id=a>one</div><div id=b>two</div><div id=r class=row><div id=c class=cell>three</div></div></div>'],
	['boxes', 'cell in a table, group in a row', D, '<div id=t class=tab><div id=a class=cell>a</div><div id=b class=cell>b</div><div id=r class=row><div id=g class=grp><div id=s class=row><div id=c class=cell>c</div></div></div></div></div>'],
	['boxes', 'table straight in a table', D, '<div id=t class=tab><div id=u class=tab><div id=a class=cell>a</div></div></div>'],
	['boxes', 'display contents', D, '<div id=t class=tab><div style="display:contents"><div id=r class=row><div style="display:contents"><div id=a class=cell>a</div><div id=b class=cell>b</div></div></div></div></div>'],
	['boxes', 'absolute box in a row', `${D}.tab{border-spacing:1px}`, '<div id=t class=tab><div id=r class=row><div id=x style="position:absolute">xx</div><div id=a class=cell>aa</div></div><div id=y style="position:absolute">y</div></div>'],
	['boxes', 'absolute cell is a block', D, '<div id=p style="position:relative;height:4px"><div id=a class=cell style="position:absolute;right:1px">aa</div></div>'],
	['boxes', 'cells as flex items', D, '<div id=p style="display:flex;gap:1px"><div id=a class=cell>aa</div><div id=b class=cell>b</div><div id=t class=tab><div id=c class=cell>c</div></div></div>'],
	['boxes', 'cells in a span share the line', D, '<div id=p>a<span><b id=a class=cell>x</b><b id=b class=cell>y</b></span>z</div>'],
	['boxes', 'relative row and cell', T, table('', 'a|b', 'c|[style="position:relative;left:1px"]d').replace('id=r0', 'id=r0 style="position:relative;top:1px"')],
	['boxes', 'empty tables', D, '<div id=t class=tab style="border-spacing:1px;padding:1px"></div><div id=u class=tab style="border-spacing:1px"><div id=r class=row></div></div><div id=v class=tab style="width:9px;height:4px"></div><div id=n>x</div>'],
	['boxes', 'empty groups and rows', `${D}.tab{border-spacing:1px}`, '<div id=t class=tab><div id=g class=grp></div><div id=h class=grp><div id=r class=row><div id=a class=cell>x</div></div><div id=s class=row></div></div></div>'],
	['widths', 'shrinks to fit', T, `<div id=p style="width:20px">${table('', 'one two three four|a', 'x|five six seven')}</div>`],
	['widths', 'as narrow as its words', T, `<div id=p style="width:4px">${table('', 'one two three four|a', 'x|five six seven')}</div>`],
	['widths', 'extra goes by content', T, table('style="width:40px"', 'aaaa|b|cc')],
	['widths', 'fixed, auto and percentage cells', T, table('style="width:40px"', '[style="width:5px"]a|[style="width:25%"]b|c')],
	['widths', 'all cells sized', T, table('style="width:40px"', '[style="width:5px"]a|[style="width:10px"]b')],
	['widths', 'all percentages', T, table('style="width:40px"', '[style="width:10%"]a|[style="width:30%"]b')],
	['widths', 'percentages widen it', T, table('', '[style="width:20%"]aa|bb')],
	['widths', 'percentages past 100', T, `<div style="width:50px">${table('', '[style="width:60%"]aa|[style="width:60%"]bbb|c')}</div>`],
	['widths', 'percentages of cells with padding', T, table('style="width:40px"', '[style="width:25%;padding:0 2px"]a|b')],
	['widths', 'percentages in a nested table', T, '<table id=t><tr><td id=a><table id=u><tr><td id=b style="width:20%">aa</td><td id=c>bb</td></tr></table></td></tr></table>'],
	['widths', 'min-width and max-width of cells', T, table('', '[style="min-width:6px"]a|[style="max-width:4px"]b b b b b')],
	['widths', 'narrower than its content', T, table('style="width:2px"', 'aaaa|bb')],
	['widths', 'max-width', T, table('style="max-width:9px"', 'aa aa aa|bb bb')],
	['widths', 'box-sizing', T, table('style="box-sizing:border-box;width:20px;padding:1px;border:1px solid"', '[style="box-sizing:border-box;width:6px;padding:1px"]a|b')],
	['fixed', 'columns from the first row', `${T}table{table-layout:fixed;width:40px}`, table('', '[style="width:10px"]a|b|c', '[style="width:20px"]a|b|c')],
	['fixed', 'percentages with padding', `${T}table{table-layout:fixed}`, table('style="width:43px"', '|[style="width:50%;padding:1px 2px"]') + table('style="width:3px"', '|[style="width:50%;padding:1px 2px"]').replaceAll('id=', 'id=u')],
	['fixed', 'colspan over a sized col', `${T}table{table-layout:fixed}`, '<div style="width:14px"><table id=t style="width:75%"><col id=x style="width:20%"><tr><td id=a colspan=4 style="width:14px"></td></tr></table><table id=u style="width:6px"><tr><td id=b style="width:2px;padding:0 2px;box-sizing:border-box"></td></tr></table></div>'],
	['fixed', 'percentages', `${T}table{table-layout:fixed;width:40px}`, table('', '[style="width:25%"]aaaaaaaaaaaaaa|b|c')],
	['fixed', 'spans share', `${T}table{table-layout:fixed;width:40px}`, table('', '[colspan=2 style="width:10px"]a|b', 'a|b|c')],
	['fixed', 'from cols', `${T}table{table-layout:fixed;width:40px}`, `<table id=t><col id=x style="width:4px"><col id=y><tr><td id=a style="width:9px">a</td><td id=b>b</td><td id=c>c</td></tr></table>`],
	['fixed', 'needs a width', `${T}table{table-layout:fixed}`, table('', 'aaaa|b')],
	['spacing', 'one value', `${T}table{border-spacing:1px;border:1px solid;padding:1px}`, table('', 'aa|b', 'c|dd')],
	['spacing', 'two values', `${T}table{border-spacing:2px 1px}`, table('style="width:30px"', 'aa|b', 'c|dd')],
	['spacing', 'inherited', `${T}#p{border-spacing:1px}table{border-spacing:inherit}`, `<div id=p>${table('', 'aa|b')}</div>`],
	['spans', 'colspan', T, table('', '[colspan=2]a|b', 'c|d|e')],
	['spans', 'colspan of long text', T, table('', '[colspan=2]some words here|b', 'c|ddd|e')],
	['spans', 'colspan past the last column', `${T}table{border-spacing:1px}`, table('', '[colspan=9]a', 'c|d')],
	['spans', 'columns no cell starts in', `${T}table{border-spacing:1px}`, table('', '[colspan=3]aaaaaaa|b', '[colspan=3]cc|d')],
	['spans', 'order of overlapping colspans', T, table('', '|[colspan=4]a', '[colspan=4 style="width:6px"]')],
	['spans', 'rowspan', T, table('', '[rowspan=2]<p>a</p><p>a</p><p>a</p>|b', 'c', 'd|e')],
	['spans', 'rowspan past the last row', T, table('', '[rowspan=9]a|b', 'c', 'd')],
	['spans', 'rowspan zero', T, table('', '[rowspan=0]a|b', 'c', 'd')],
	['spans', 'rowspan stops at its group', T, '<table id=t><tbody id=g><tr><td id=a rowspan=5>a</td><td id=b>b</td></tr></tbody><tbody id=h><tr><td id=c>c</td><td id=d>d</td></tr></tbody></table>'],
	['spans', 'both', `${T}table{border-spacing:1px}`, table('', 'a|[rowspan=2 colspan=2 style="height:7px"]b|c', 'd|e', 'f|g|h|i')],
	['spans', 'bad values', T, table('', '[colspan=0]a|[colspan=x]b|[colspan=" 2px"]c|[colspan=-3]d', 'a|b|c|d|e')],
	['spans', 'huge values', T, table('', '[colspan=1000000000 rowspan=1000000000]a|b', 'c')],
	['rows', 'heights of rows and cells', T, table('', '[style="height:3px"]a|b', 'c|d').replace('id=r1', 'id=r1 style="height:2px"')],
	['rows', 'cell heights and box-sizing', T, table('', '[style="height:3px;padding:1px"]a|[style="height:3px;padding:1px;box-sizing:border-box"]b')],
	['rows', 'table height spreads by content', T, table('style="height:12px"', '<p>a</p><p>a</p>|b', 'c|d')],
	['rows', 'table height spares sized rows', T, table('style="height:12px"', '[style="height:2px"]a|b', 'c|d')],
	['rows', 'percentage heights', T, table('style="height:20px"', '[style="height:50%"]a|b', 'c|d')],
	['rows', 'height of a group', T, '<table id=t style="height:14px"><tbody id=g style="height:5px"><tr id=r><td id=a>a</td></tr><tr id=s><td id=b>b</td></tr></tbody><tbody id=h><tr><td id=c>c</td></tr></tbody></table>'],
	['rows', 'rowspan over empty rows', T, table('', '[rowspan=3 style="height:8px"]', '', '')],
	['rows', 'group with a height and no rows', T, '<table id=t><tbody id=g style="height:7px"></tbody></table>'],
	['rows', 'only the first header is one', T, '<table id=t style="height:9px"><thead id=g><tr><td id=a></td></tr></thead><thead id=h><tr><td id=b></td></tr></thead></table>'],
	['rows', 'min-height of the table', T, table('style="min-height:6px"', 'a', 'b')],
	['rows', 'percentage height inside a cell', T, '<table id=t><tr><td id=a style="height:6px"><div id=x style="height:50%"></div></td><td><div id=y style="height:50%">y</div></td></tr></table>'],
	['rows', 'percentage height inside a sized table', T, '<table id=t style="height:6px"><tr><td id=a><div id=x style="height:50%"></div></td></tr></table>'],
	['align', 'baselines', T, '<table id=t><tr id=r><td id=a style="padding-top:2px"><div id=x>x</div></td><td id=b><div id=y style="width:1px">x x x x</div></td><td id=c><div id=z style="height:2px"></div></td></tr></table>'],
	['align', 'top, middle and bottom', T, aligned('height:7px;vertical-align:baseline', 'vertical-align:top', 'vertical-align:middle', 'vertical-align:bottom')],
	['align', 'with padding', `${T}td{padding:1px 0 2px}`, aligned('height:9px;vertical-align:baseline', 'vertical-align:top', 'vertical-align:middle', 'vertical-align:bottom')],
	['align', 'other values are the baseline', T, aligned('height:7px;padding-top:3px', 'vertical-align:sub', 'vertical-align:2px', 'vertical-align:text-top')],
	['align', 'from the row, group and element', 'table{border-spacing:0}td{padding:0}', '<table id=t><tr id=r style="vertical-align:bottom"><td id=a><div id=x>x</div></td><td id=b style="height:5px"></td></tr><tr id=s><td id=c><div id=y>y</div></td><td id=d style="height:4px"></td></tr></table>'],
	['align', 'baseline across a rowspan', T, '<table id=t><tr id=r><td id=a rowspan=2 style="padding-top:3px"><div id=x>x</div></td><td id=b><div id=y>y</div></td></tr><tr id=s><td id=c>c</td></tr></table>'],
	['collapse', 'one cell', C, table('', `[${O}]aa`)],
	['collapse', 'equal borders', C, table('', `[${B}]aa|[${B}]b`, `[${B}]c|[${B}]d`)],
	['collapse', 'the widest wins', C, table('', `[${B}]aa|b|[${O}]c`, `c|[${B}]d|e`)],
	['collapse', 'a wide bottom border', C, table('', `[${O}]a|[style="border:1px solid;border-bottom:6px solid"]b`, 'c|d')],
	['collapse', 'wide borders in the last row', C, table('', 'aa|b', 'd|[style="border:6px solid"]c')],
	['collapse', 'left border in the second row', C, table('', 'aa|b', '[style="border-left:6px solid"]c|d')],
	['collapse', 'colspan', C, table('', '[colspan=2 style="border:2px solid"]aaaaaa', `c|[${B}]d`)],
	['collapse', 'rowspan', C, table('', '[rowspan=2]a|b', '[style="border:4px solid"]c', `[rowspan=0 ${B}]d|[${O}]e`, 'f')],
	['collapse', 'overlapping cells', C, table('', '|[rowspan=2 style="border:2px solid"]', '[colspan=3]')],
	['collapse', 'short row', C, table('', `[${B}]a|[${B}]b`, `[${B}]c`)],
	['collapse', 'table border, spacing and padding', `${C}table{border:4px solid;border-spacing:3px;padding:3px}`, table('', `[${O}]aa|[${O}]b`, `[${O}]c|[${O}]d`)],
	['collapse', 'widths and heights', C, table('style="border:2px solid;width:20px;height:12px"', '[style="border:2px solid;width:6px;height:3px"]aa|[style="border:4px solid;width:6px;box-sizing:border-box"]b')],
	['collapse', 'content-box and percentages', C, table('style="box-sizing:content-box;border:1px solid;width:20px"', `[style="border:2px solid;width:50%"]aa|[${O}]b`)],
	['collapse', 'fixed', C, table('style="table-layout:fixed;border:2px solid;width:20px"', `[style="border:2px solid;width:5px"]aa|[${O}]b`)],
	['collapse', 'row and group borders', C, '<table id=t><tbody id=g style="border:4px solid"><tr id=r style="border:2px solid"><td id=a>a</td><td id=b>b</td></tr><tr id=s><td id=c>c</td><td id=d>d</td></tr></tbody></table>'],
	['collapse', 'col borders', C, '<table id=t><colgroup id=g style="border-left:4px solid"><col id=x style="border-right:2px solid"><col id=y></colgroup><tr id=r><td id=a>a</td><td id=b>b</td></tr></table>'],
	['collapse', 'top border of a col', C, '<table id=t><col style="border-top:2px solid"><tr id=r><td id=a>a</td></tr></table>'],
	['collapse', 'hidden border', C, table('', `[style="border:2px solid;border-right-style:hidden"]aa|[${B}]b`)],
	['collapse', 'caption', `${C}table{border:4px solid}`, '<table id=t><caption id=c>one</caption><tr id=r><td id=a style="border:1px solid">a</td></tr></table>'],
	['collapse', 'nested', C, `<table id=u><tr><td id=x ${B}>${table('', `[${O}]a`)}</td><td id=y style="border-collapse:separate"><table id=v ${B}><tr><td id=z ${O}>z</td></tr></table></td></tr></table>`],
	['collapse', 'anonymous table', D, '<div id=p style="border-collapse:collapse"><div id=r class=row><div id=a class=cell style="border:2px solid">a</div><div id=b class=cell>b</div></div></div>'],
	['collapse', 'no cells', C, '<table id=t style="border:4px solid;padding:1px"></table><table id=u style="border:4px solid"><tbody id=g></tbody></table>'],
	['spacing', 'anonymous table', D, '<div id=p style="border-spacing:2px"><div id=r class=row><div id=a class=cell>a</div><div id=b class=cell>b</div></div></div>'],
	['caption', 'top', T, '<table id=t style="border:1px solid"><caption id=c>one two three</caption><tr id=r><td id=a>aa</td></tr></table><div id=n>x</div>'],
	['caption', 'bottom, with a height', T, '<table id=t style="height:8px;caption-side:bottom"><caption id=c style="margin:1px">one</caption><tr id=r><td id=a>aa</td></tr></table><div id=n>x</div>'],
	['caption', 'both sides', T, '<table id=t><caption id=c>one</caption><tr id=r><td id=a>aaaaa</td></tr><caption id=d style="caption-side:bottom">two</caption></table>'],
	['cols', 'widths', T, '<table id=t style="border-spacing:1px;border:1px solid"><colgroup id=g><col id=x style="width:5px"><col id=y span=2></colgroup><tr id=r><td id=a>aa</td><td id=b>b</td><td>c</td></tr><tr><td>aa</td></tr></table>'],
	['cols', 'group width and span', T, '<table id=t><colgroup id=g span=2 style="width:4px"></colgroup><colgroup id=h style="width:6px"><col id=x><col id=y style="width:3px"></colgroup><tr><td id=a>a</td><td id=b>b</td><td id=c>c</td><td id=d>d</td></tr></table>'],
	['cols', 'more cols than cells', `${D}.tab{border-spacing:1px}`, '<div id=t class=tab><div id=x class=col style="width:3px"></div><div id=y class=col style="width:4px">text</div><div id=r class=row><div id=a class=cell>a</div></div></div>'],
	['cols', 'percentages', T, '<table id=t style="width:40px"><col style="width:25%"><tr><td id=a>a</td><td id=b>b</td></tr></table>'],
	['cols', 'percentage of a spanning cell', T, `<div style="width:47px">${table('', 'abcde abcde a|a', '[colspan=2 style="width:50%"]abcdefg')}</div>`],
	['cols', 'columns of a table with no rows', T, '<table id=t style="padding:1px 2px"><col id=x><col id=y style="width:3px"></table>'],
	['cols', 'collapsed column', T, '<table id=t><col><col style="visibility:collapse"><tr><td id=a>aa</td><td id=b>bb</td><td id=c>c</td></tr></table>'],
	['inside', 'inline-table in a line', `${D}`, '<div id=p>x<div id=t class=itab style="padding:1px"><div class=row><div id=a class=cell>a</div></div><div class=row><div id=b class=cell>b</div></div></div><span id=s>y</span></div>'],
	['inside', 'inline-table under a caption', T, '<div id=p>x<table id=t style="display:inline-table"><caption id=c><p>a</p><p>b</p></caption><tr><td id=a>x</td></tr></table><span id=s>y</span></div>'],
	['inside', 'inline-block around a table', T, `<div id=p>x<div id=i style="display:inline-block">${table('', 'a', 'b')}</div><span id=s>y</span></div>`],
	['inside', 'flex items', T, `<div id=p style="display:flex;width:20px">${table('style="width:2px"', 'aaaaa')}<div id=x style="flex:1">x</div></div><div id=q style="display:flex;width:6px"><table id=u style="min-width:0;flex:1 1 0"><tr><td id=a>aaaaa</td></tr></table><div id=y style="flex:1">zzzzz</div></div>`],
	['inside', 'stretched flex items', T, `<div style="display:flex;height:6px">${table('', 'a|b')}</div><div style="display:flex;flex-direction:column;width:20px"><table id=u><tr><td id=a>aa</td></tr></table></div>`],
	['inside', 'absolute', T, `<div style="position:relative;height:5px;width:30px">${table('style="position:absolute;left:0;right:0"', 'aa')}</div>`],
	['inside', 'nested tables', T, `<table id=u><tr><td id=x>${table('', 'aa|b', 'c|dd')}</td><td id=y>y</td></tr></table>`],
];

const words = (r: (n: number) => number, n: number) => Array.from({ length: 1 + r(n) }, () => 'abcdefgh'.slice(0, 1 + r(8))).join(' ');

export function generated(count: number, seed = 1): Case[] {
	let s = seed * 7919;
	const r = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
	const pick = <X>(...v: X[]): X => v[r(v.length)]!;
	const some = (p: number, v: () => string) => (r(100) < p ? v() : '');
	return Array.from({ length: count }, (_, k): Case => {
		let id = 0;
		// Which spans cells of the table being made may have: 1 columns, 2 rows.
		let spans = 3;
		const n = () => `id=n${id++}`;
		const text = () => words(r, 4);
		const edge = () => some(20, () => `padding:${r(2)}px ${r(3)}px;`) + some(16, () => `border:${pick(1, 1, 2)}px solid;`) + some(10, () => 'box-sizing:border-box;');
		const size = () => some(25, () => `width:${pick(`${1 + r(14)}px`, `${1 + r(14)}px`, `${10 * (1 + r(5))}%`)};`) + some(18, () => `height:${1 + r(5)}px;`);
		const inside = (depth: number): string => {
			const x = r(10);
			if (depth < 2 && x === 0) return table(depth + 1);
			if (depth < 2 && x === 1) return `<div ${n()} style="display:flex;${some(40, () => 'gap:1px;')}">${Array.from({ length: 1 + r(3) }, () => `<div ${n()} style="${some(40, () => 'flex:1;')}${size()}">${text()}</div>`).join('')}</div>`;
			if (x === 2) return `<div ${n()} style="${size()}${edge()}">${text()}</div>${text()}`;
			return text();
		};
		const cell = (depth: number, el: string) => {
			const attrs = el === 'td' ? some(spans & 1 ? 15 : 0, () => ` colspan=${2 + r(3)}`) + some(spans & 2 ? 15 : 0, () => ` rowspan=${2 + r(2)}`) : '';
			return `<${el} ${n()} class=cell style="${size()}${edge()}${some(15, () => `vertical-align:${pick('top', 'middle', 'bottom')};`)}${some(8, () => `min-width:${r(9)}px;`)}${some(8, () => `max-width:${1 + r(9)}px;`)}"${attrs}>${some(92, () => inside(depth))}</${el}>`;
		};
		const row = (depth: number, el: string, cd: string) => {
			const cells = Array.from({ length: 1 + r(4) }, () => (el === 'div' && r(12) === 0 ? pick(`<div ${n()}>${text()}</div>`, text()) : cell(depth, cd))).join('');
			return el === 'div' && r(12) === 0 ? cells : `<${el} ${n()} class=row style="${some(15, () => `height:${1 + r(5)}px;`)}${some(6, () => `border:${1 + r(2)}px solid;`)}">${cells}</${el}>`;
		};
		const table = (depth: number): string => {
			const outer = spans;
			const real = r(3) > 0;
			const collapse = r(5) === 0;
			// See the gap 'overlapping cells'.
			spans = collapse ? 1 + r(2) : 3;
			const style = `${some(35, () => `width:${pick(`${5 + r(40)}px`, `${25 * (1 + r(4))}%`)};`)}${some(25, () => `height:${2 + r(12)}px;`)}${some(30, () => `border-spacing:${pick('1px', '1px 0', '2px 1px')};`)}${some(12, () => 'table-layout:fixed;')}${edge()}${collapse ? 'border-collapse:collapse;border:2px solid;' : 'border-collapse:separate;'}`;
			const caption = some(15, () => (real ? `<caption ${n()} style="${some(40, () => 'caption-side:bottom;')}">${text()}</caption>` : `<div ${n()} class=cap>${text()}</div>`));
			const cols = some(real ? 20 : 0, () => `<colgroup>${Array.from({ length: 1 + r(3) }, () => `<col ${r(10) < 6 ? `${n()} style="width:${pick(`${1 + r(12)}px`, '20%')};"` : ''}${some(20, () => ' span=2')}>`).join('')}</colgroup>`);
			const rows = () => Array.from({ length: 1 + r(3) }, () => row(depth, real ? 'tr' : 'div', real ? 'td' : 'div')).join('');
			const groups = r(3) === 0 ? Array.from({ length: 1 + r(3) }, () => { const g = pick('thead', 'tbody', 'tfoot'); return real ? `<${g} ${n()} style="${some(15, () => `height:${2 + r(6)}px;`)}">${rows()}</${g}>` : `<div ${n()} class=${pick('grp', 'head', 'foot')}>${rows()}</div>`; }).join('') : rows();
			spans = outer;
			return real ? `<table ${n()} style="${style}">${caption}${cols}${groups}</table>` : `<div ${n()} class=${pick('tab', 'tab', 'tab', 'itab')} style="${style}">${caption}${groups}</div>`;
		};
		return ['generated', `#${seed}.${k}`, D + T, `<div id=root style="width:${10 + r(60)}px">${table(0)}</div>`];
	});
}
