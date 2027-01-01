import { Disablable, Focusable, FormControl, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';
import { registerSteps } from '../dom/steps.ts';
import { childTextContent } from '../dom/text-content.ts';
import { controlValueChanged } from '../css/style-document.ts';

/** The textarea reset algorithm, which `form.reset()` runs. */
export let resetTextArea: (textarea: HTMLTextAreaElement) => void;

let cloneTextArea: (textarea: HTMLTextAreaElement, copy: HTMLTextAreaElement) => void;

export class HTMLTextAreaElement extends mixin(HTMLElement, [Disablable, Focusable, FormControl]) {
	static {
		// Clearing the dirty value flag makes the value follow the child text content again.
		resetTextArea = (textarea) => {
			const previous = textarea.value;
			textarea.#storeValue(null);
			if (textarea.value !== previous) {
				textarea.notify([textarea]);
			}
		};
		// https://html.spec.whatwg.org/multipage/form-elements.html#the-textarea-element:concept-node-clone-ext
		cloneTextArea = (textarea, copy) => {
			copy.#storeValue(textarea.#value);
		};
	}

	/** The raw value once the dirty value flag is set; until then the child text content is. */
	#value: string | null = null;

	/** Sets the raw value, or clears the dirty value flag with null, and tells the stylesheet, which matches
	 * `:placeholder-shown` on it. */
	#storeValue(value: string | null): void {
		this.#value = value;
		controlValueChanged(this, value);
	}

	get type(): string {
		return 'textarea';
	}

	get defaultValue(): string {
		return childTextContent(this);
	}

	set defaultValue(value: string) {
		this.textContent = `${value}`;
	}

	// https://html.spec.whatwg.org/multipage/form-elements.html#dom-textarea-value
	get value(): string {
		return normalizeNewlines(this.#value ?? this.defaultValue);
	}

	set value(value: string) {
		const previous = this.value;
		this.#storeValue(value === null ? '' : `${value}`);
		if (this.value !== previous) {
			this.notify([this]);
		}
	}

	get textLength(): number {
		return this.value.length;
	}
}

registerSteps({
	// A clone keeps the raw value and the dirty value flag, so it doesn't fall back to its text.
	cloned(node, { copy }) {
		if (node instanceof HTMLTextAreaElement) {
			cloneTextArea(node, copy as HTMLTextAreaElement);
		}
	},
});

/** https://infra.spec.whatwg.org/#normalize-newlines */
function normalizeNewlines(value: string): string {
	return value.replace(/\r\n?/g, '\n');
}
