import {
	Disablable,
	type Element,
	Focusable,
	FormControl,
	HTMLElement,
	type HTMLOptGroupElement,
	type HTMLOptionElement,
	HTMLOptionsCollection,
	type KeyboardEvent,
	optionState,
} from '../dom.ts';
import { dispatch } from '../events/event-target.ts';
import { keyboardDefault, type KeyboardDefault } from '../events/keyboard-default.ts';
import { isActuallyDisabled } from './disabled.ts';
import { HTMLCollection } from '../dom/html-collection.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';
import { listOfOptions, selectedness, setSelectedness } from './selectedness.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLSelectElement
	extends mixin(HTMLElement, [Disablable, Focusable, FormControl])
	implements KeyboardDefault
{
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

	/**
	 * There is no picker to open, so arrow keys choose the previous or next option and Home and End the
	 * first or last, skipping disabled ones, as a closed drop-down does on Windows and Linux. A change
	 * fires `input` and `change`.
	 */
	[keyboardDefault](event: KeyboardEvent): boolean {
		if (event.type !== 'keydown' || event.ctrlKey || event.altKey || event.metaKey) {
			return false;
		}
		const all = listOfOptions(this);
		const enabled = (option: HTMLOptionElement | undefined): boolean =>
			option !== undefined && !isActuallyDisabled(option);
		if (!all.some(enabled)) {
			return false;
		}
		// Steps start from the selected option even when it is disabled, and skip disabled ones.
		const current = all.findIndex((option) => selectedness(option));
		const step = (from: number, by: 1 | -1): HTMLOptionElement | undefined => {
			for (let index = from + by; index >= 0 && index < all.length; index += by) {
				if (enabled(all[index])) {
					return all[index];
				}
			}
			return undefined;
		};
		let next: HTMLOptionElement | undefined;
		switch (event.key) {
			case 'ArrowDown':
			case 'ArrowRight':
				next = step(current, 1);
				break;
			case 'ArrowUp':
			case 'ArrowLeft':
				next = current < 0 ? step(-1, 1) : step(current, -1);
				break;
			case 'Home':
			case 'PageUp':
				next = step(-1, 1);
				break;
			case 'End':
			case 'PageDown':
				next = step(all.length, -1);
				break;
			default:
				return false;
		}
		if (next && !selectedness(next)) {
			this.#selectOnly(next);
			dispatch(this, {
				event: new Event('input', { bubbles: true, composed: true }),
				isTrusted: true,
			});
			dispatch(this, { event: new Event('change', { bubbles: true }), isTrusted: true });
		}
		return true;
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
