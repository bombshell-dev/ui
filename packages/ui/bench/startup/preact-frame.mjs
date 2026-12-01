import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { renderFirstFrame, rows } from './frame.mjs';
import { report } from './report.mjs';

function List() {
	const [labels] = useState(() => Array.from({ length: rows }, (_, index) => `row ${index}`));
	return h(
		'div',
		{ style: { flexDirection: 'column' } },
		labels.map((label) => h('span', { key: label, style: { color: 'cyan' } }, label)),
	);
}

await renderFirstFrame((document) => render(h(List, null), document.documentElement));
report();
