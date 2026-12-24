/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import {
	type HTMLElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	type HTMLSelectElement,
	type Node,
} from '../dom.ts';
import { HTMLCollection } from '../dom/html-collection.ts';
import { listOfOptions } from './selectedness.ts';

export class HTMLOptionsCollection extends HTMLCollection {
	readonly #select: HTMLSelectElement;

	constructor(select: HTMLSelectElement) {
		super(() => listOfOptions(select));
		this.#select = select;
	}

	override get length(): number {
		return listOfOptions(this.#select).length;
	}

	override set length(value: number) {
		const length = value >>> 0;
		const options = listOfOptions(this.#select);
		if (length < options.length) {
			for (const option of options.slice(length)) option.remove();
			return;
		}
		// The spec's limit, so a mistaken length can't exhaust memory.
		if (length > 100_000) return;
		const document = this.#select.ownerDocument;
		const fragment = document.createDocumentFragment();
		for (let i = options.length; i < length; i++)
			fragment.appendChild(document.createElement('option'));
		this.#select.appendChild(fragment);
	}

	get selectedIndex(): number {
		return this.#select.selectedIndex;
	}

	set selectedIndex(value: number) {
		this.#select.selectedIndex = value;
	}

	add(
		element: HTMLOptionElement | HTMLOptGroupElement,
		before?: HTMLElement | number | null,
	): void {
		if (!(element instanceof HTMLOptionElement || element instanceof HTMLOptGroupElement)) {
			throw new TypeError('add requires an option or optgroup');
		}
		const select = this.#select;
		if (element.contains(select)) {
			throw new DOMException('cannot add an ancestor of the select', 'HierarchyRequestError');
		}
		let reference: Node | null = null;
		if (typeof before === 'number') {
			reference = listOfOptions(select)[before] ?? null;
		} else if (before != null) {
			if (!select.contains(before)) {
				throw new DOMException('before is not a descendant of the select', 'NotFoundError');
			}
			reference = before;
		}
		if (reference === element) return;
		const parent = reference ? reference.parentNode! : select;
		parent.insertBefore(element, reference);
	}

	remove(index: number): void {
		listOfOptions(this.#select)[index]?.remove();
	}
}
