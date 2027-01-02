/* oxlint-disable bombshell-dev/exported-function-async -- DOM constructors return the proxy synchronously. */
import { isArrayIndex } from './array-index.ts';

interface IndexedSource<Item> {
	items: () => Item[];
	namedItem?: (items: Item[], name: string) => Item | null;
}

/** Expose the current items as read-only indexed properties on a live DOM collection. */
export function createIndexedProxy<T extends object, Item>(
	collection: T,
	{ items, namedItem }: IndexedSource<Item>,
): T {
	return new Proxy(collection, {
		get(target, key, receiver) {
			if (isArrayIndex(key)) return items()[Number(key)];
			if (namedItem && typeof key === 'string' && !Reflect.has(target, key)) {
				return namedItem(items(), key) ?? undefined;
			}
			return Reflect.get(target, key, receiver);
		},
		has(target, key) {
			return isArrayIndex(key) ? Number(key) < items().length : Reflect.has(target, key);
		},
		getOwnPropertyDescriptor(target, key) {
			if (!isArrayIndex(key)) return Reflect.getOwnPropertyDescriptor(target, key);
			const value = items()[Number(key)];
			if (value === undefined) return undefined;
			return { value, writable: false, enumerable: true, configurable: true };
		},
		ownKeys(target) {
			return [...Object.keys(items()), ...Reflect.ownKeys(target)];
		},
		set(target, key, value, receiver) {
			return !isArrayIndex(key) && Reflect.set(target, key, value, receiver);
		},
		defineProperty(target, key, descriptor) {
			return !isArrayIndex(key) && Reflect.defineProperty(target, key, descriptor);
		},
		deleteProperty(target, key) {
			return isArrayIndex(key)
				? Number(key) >= items().length
				: Reflect.deleteProperty(target, key);
		},
		preventExtensions() {
			// Live indices must remain able to appear and disappear.
			return false;
		},
	});
}
