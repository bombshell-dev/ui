import { stripAndCollapseAsciiWhitespace } from '../dom/ascii.ts';
import { Disablable, HTMLElement, type HTMLFormElement } from '../dom.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';
import {
	listOfOptions,
	owningSelect,
	selectedness,
	setSelectedness,
	updateSelectedness,
} from './selectedness.ts';
import { mixin } from '../dom/mixins/mixin.ts';

interface OptionState {
	selectedness: boolean;
	/** Once selectedness is dirty, the `selected` attribute no longer changes it. */
	dirty: boolean;
}

export let optionState: (option: HTMLOptionElement) => OptionState;

export class HTMLOptionElement extends mixin(HTMLElement, [Disablable]) {
	static {
		optionState = (option) => option.#state;
	}

	readonly #state: OptionState = { selectedness: false, dirty: false };

	get value(): string {
		return this.getAttributeNS(null, 'value') ?? this.text;
	}

	set value(value: string) {
		this.setAttributeNS(null, 'value', `${value}`);
	}

	/** The text content with ASCII whitespace stripped and collapsed. */
	get text(): string {
		return stripAndCollapseAsciiWhitespace(this.textContent ?? '');
	}

	set text(value: string) {
		this.textContent = `${value}`;
	}

	get label(): string {
		return this.getAttributeNS(null, 'label') ?? this.text;
	}

	set label(value: string) {
		this.setAttributeNS(null, 'label', `${value}`);
	}

	get defaultSelected(): boolean {
		return this.hasAttributeNS(null, 'selected');
	}

	set defaultSelected(value: boolean) {
		setBooleanAttribute(this, { name: 'selected', value });
	}

	get selected(): boolean {
		return selectedness(this);
	}

	set selected(value: boolean) {
		setSelectedness(this, !!value);
		optionState(this).dirty = true;
		const select = owningSelect(this);
		if (select) updateSelectedness(select);
		this.notify([select ?? this]);
	}

	/** The form owner of the option's select. */
	get form(): HTMLFormElement | null {
		return owningSelect(this)?.form ?? null;
	}

	get index(): number {
		const select = owningSelect(this);
		return select ? listOfOptions(select).indexOf(this) : 0;
	}
}
