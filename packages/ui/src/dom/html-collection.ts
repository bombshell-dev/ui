import { isArrayIndex } from './array-index.ts';
import type { Element } from '../dom.ts';
import { HTML_NS } from './namespaces.ts';

const sources = new WeakMap<HTMLCollection, () => Element[]>();

export class HTMLCollection implements Iterable<Element> {
	readonly [index: number]: Element;

	constructor(elements: () => Element[]) {
		sources.set(this, elements);
		// Indices come and go as the tree changes, so each trap looks its element up again.
		const elementAt = (key: PropertyKey): Element | undefined =>
			isArrayIndex(key) ? elements()[Number(key)] : undefined;
		const collection = new Proxy(this, {
			get(target, key, receiver) {
				if (typeof key === 'string' && !isArrayIndex(key) && !(key in target)) {
					return namedElement(elements(), key) ?? undefined;
				}
				return elementAt(key) ?? Reflect.get(target, key, receiver);
			},
			has(target, key) {
				return elementAt(key) !== undefined || Reflect.has(target, key);
			},
			getOwnPropertyDescriptor(target, key) {
				const element = elementAt(key);
				return element
					? { value: element, writable: false, enumerable: true, configurable: true }
					: Reflect.getOwnPropertyDescriptor(target, key);
			},
			ownKeys(target) {
				return [...Object.keys(elements()), ...Reflect.ownKeys(target)];
			},
			set(target, key, value, receiver) {
				return elementAt(key) === undefined && Reflect.set(target, key, value, receiver);
			},
			defineProperty(target, key, descriptor) {
				return !isArrayIndex(key) && Reflect.defineProperty(target, key, descriptor);
			},
			deleteProperty(target, key) {
				return isArrayIndex(key)
					? elementAt(key) === undefined
					: Reflect.deleteProperty(target, key);
			},
			preventExtensions() {
				// Live indices must remain able to appear and disappear.
				return false;
			},
		});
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
