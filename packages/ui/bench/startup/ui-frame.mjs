import { renderFirstFrame, rows } from './frame.mjs';
import { report } from './report.mjs';

await renderFirstFrame((document) => {
	const list = document.createElement('div');
	list.style.flexDirection = 'column';
	for (let index = 0; index < rows; index++) {
		const row = document.createElement('span');
		row.style.color = 'cyan';
		row.appendChild(document.createTextNode(`row ${index}`));
		list.appendChild(row);
	}
	document.documentElement.appendChild(list);
});
report();
