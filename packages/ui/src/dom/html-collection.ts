import { createIndexedProxy } from './indexed-proxy.ts';
import type { Element } from '../dom.ts';
import { HTML_NS } from './namespaces.ts';

const sources = new WeakMap<HTMLCollection, () => Element[]>();

/** A live collection of elements accessible by index, ID or name. */
export class HTMLCollection implements Iterable<Element> {
	readonly [index: number]: Element;

	constructor(elements: () => Element[]) {
		const collection = createIndexedProxy(this, { items: elements, namedItem: namedElement });
		sources.set(collection, elements);
		return collection;
	}

	get length(): number {
		return sources.get(this)!().length;
	}

	item(index: number): Element | null {
		return sources.get(this)!()[index >>> 0] ?? null;
	}

	namedItem(name: string): Element | null {
		return namedElement(sources.get(this)!(), `${name}`);
	}

	*[Symbol.iterator](): IterableIterator<Element> {
		for (let index = 0; index < this.length; index++) {
			yield this.item(index)!;
		}
	}
}

function namedElement(elements: Element[], name: string): Element | null {
	if (name === '') {
		return null;
	}
	return (
		elements.find(
			(element) =>
				element.id === name ||
				(element.namespaceURI === HTML_NS && element.getAttribute('name') === name),
		) ?? null
	);
}
