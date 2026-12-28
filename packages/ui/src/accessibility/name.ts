import { Element } from '../dom.ts';
import { findElement } from '../dom/traverse.ts';

/**
 * Whether an author named `element`, by `aria-labelledby`, `aria-label` or else `title`, which decides
 * the role of sections, forms, asides and images with an empty `alt`. This stands in for the accessible name computation until the
 * accessibility tree needs the name itself.
 * https://w3c.github.io/accname/#computation-steps
 */
export function hasAccessibleName(
	element: Element,
	{ title = true }: { title?: boolean } = {},
): boolean {
	const labelledBy = element.getAttributeNS(null, 'aria-labelledby');
	if (labelledBy !== null) {
		const root = element.getRootNode();
		const nodes = root instanceof Element ? [root] : root.childNodes;
		for (const id of labelledBy.split(/[\t\n\f\r ]+/).filter(Boolean)) {
			const label = findElement(nodes, (candidate) => candidate.id === id);
			if (label?.textContent?.trim()) {
				return true;
			}
		}
	}
	const names = [element.getAttributeNS(null, 'aria-label')];
	if (title) {
		names.push(element.getAttributeNS(null, 'title'));
	}
	return names.some((value) => value !== null && value.trim() !== '');
}
