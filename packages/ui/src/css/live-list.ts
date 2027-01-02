import { isArrayIndex } from '../dom/array-index.ts';

/**
 * Wraps `target`, a list interface such as `StyleSheetList` or `CSSRuleList`, so that its array indices read
 * `items()` as it is at each access, as WebIDL's indexed getters do. Indices can't be written or defined.
 */
export function liveList<List extends object, Item>(
	target: List,
	items: () => readonly Item[],
): List {
	const itemAt = (key: PropertyKey): Item | undefined =>
		isArrayIndex(key) ? items()[Number(key)] : undefined;
	return new Proxy(target, {
		get(object, key, receiver) {
			return itemAt(key) ?? Reflect.get(object, key, receiver);
		},
		has(object, key) {
			return itemAt(key) !== undefined || Reflect.has(object, key);
		},
		getOwnPropertyDescriptor(object, key) {
			const item = itemAt(key);
			return item === undefined
				? Reflect.getOwnPropertyDescriptor(object, key)
				: { value: item, writable: false, enumerable: true, configurable: true };
		},
		ownKeys(object) {
			return [...Object.keys(items()), ...Reflect.ownKeys(object)];
		},
		set(object, key, value, receiver) {
			return !isArrayIndex(key) && Reflect.set(object, key, value, receiver);
		},
		defineProperty(object, key, descriptor) {
			return !isArrayIndex(key) && Reflect.defineProperty(object, key, descriptor);
		},
		deleteProperty(object, key) {
			return isArrayIndex(key) ? itemAt(key) === undefined : Reflect.deleteProperty(object, key);
		},
		preventExtensions() {
			// Live indices must remain able to appear and disappear.
			return false;
		},
	});
}
