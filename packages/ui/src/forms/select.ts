import {
	Disablable,
	type Element,
	Focusable,
	FormControl,
	HTMLElement,
	type HTMLOptGroupElement,
	type HTMLOptionElement,
	HTMLOptionsCollection,
	optionState,
} from '../dom.ts';
import { HTMLCollection } from '../dom/html-collection.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';
import { listOfOptions, selectedness, setSelectedness } from './selectedness.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLSelectElement extends mixin(HTMLElement, [Disablable, Focusable, FormControl]) {
	#options?: HTMLOptionsCollection;
	#selectedOptions?: HTMLCollection;

	get type(): string {
		return this.multiple ? 'select-multiple' : 'select-one';
	}

	get multiple(): boolean {
		return this.hasAttributeNS(null, 'multiple');
	}

	set multiple(value: boolean) {
		setBooleanAttribute(this, { name: 'multiple', value });
	}

	get size(): number {
		const size = Number.parseInt(this.getAttributeNS(null, 'size') ?? '', 10);
		return Number.isFinite(size) && size >= 0 ? size : 0;
	}

	set size(value: number) {
		this.setAttributeNS(null, 'size', `${value >>> 0}`);
	}

	/** The option children, and the option children of optgroup children, in tree order. */
	get options(): HTMLOptionsCollection {
		return (this.#options ??= new HTMLOptionsCollection(this));
	}

	get length(): number {
		return listOfOptions(this).length;
	}

	set length(value: number) {
		this.options.length = value;
	}

	item(index: number): Element | null {
		return listOfOptions(this)[index >>> 0] ?? null;
	}

	namedItem(name: string): Element | null {
		return this.options.namedItem(name);
	}

	add(
		element: HTMLOptionElement | HTMLOptGroupElement,
		before?: HTMLElement | number | null,
	): void {
		this.options.add(element, before);
	}

	override remove(index?: number): void {
		if (arguments.length === 0) {
			super.remove();
			return;
		}
		this.options.remove(index!);
	}

	get selectedOptions(): HTMLCollection {
		return (this.#selectedOptions ??= new HTMLCollection(() =>
			listOfOptions(this).filter((option) => selectedness(option)),
		));
	}

	get selectedIndex(): number {
		return listOfOptions(this).findIndex((option) => selectedness(option));
	}

	set selectedIndex(value: number) {
		this.#selectOnly(listOfOptions(this)[value | 0]);
	}

	get value(): string {
		return listOfOptions(this).find((option) => selectedness(option))?.value ?? '';
	}

	set value(value: string) {
		const target = `${value}`;
		this.#selectOnly(listOfOptions(this).find((option) => option.value === target));
	}

	#selectOnly(target: HTMLOptionElement | undefined): void {
		for (const option of listOfOptions(this)) {
			setSelectedness(option, false);
		}
		if (target) {
			setSelectedness(target, true);
			optionState(target).dirty = true;
		}
		this.notify([this]);
	}
}
