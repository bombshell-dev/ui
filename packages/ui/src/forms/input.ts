/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { asciiLowercase } from '../dom/ascii.ts';
import {
	Disablable,
	Focusable,
	FormControl,
	type Element,
	HTMLElement,
	implicitlySubmit,
	KeyboardActivation,
	type KeyboardEvent,
	submitForm,
} from '../dom.ts';
import { activation, type Activatable, type ActivationBehavior } from '../events/activation.ts';
import { activationKeys, type ActivationKeys } from '../events/keyboard-activation.ts';
import { keyboardDefault } from '../events/keyboard-default.ts';
import { fireSyntheticClick } from '../events/synthetic-click.ts';
import { isActuallyDisabled } from './disabled.ts';
import { isFocusable } from '../focus/focusable.ts';
import { computedStyle, controlValueChanged } from '../css/style-document.ts';
import { registerSteps } from '../dom/steps.ts';
import { dispatch } from '../events/event-target.ts';
import { syncCheckedState } from './checked-state.ts';
import { getBuiltInInternals } from './element-internals.ts';
import { markRadioTree, radioGroup, radiosInserted } from './radio-group.ts';
import { setBooleanAttribute } from '../dom/attributes/reflect.ts';
import type { Direction, SelectionOffsets, TextUpdate } from '../editing/editor.ts';
import { mixin } from '../dom/mixins/mixin.ts';

type SelectionDirection = 'none' | 'forward' | 'backward';
type SelectionMode = 'select' | 'start' | 'end' | 'preserve';
const textInputTypes = new Set(['text', 'search', 'tel', 'url', 'password']);

const inputTypes = new Set([
	...textInputTypes,
	'hidden',
	'email',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'number',
	'range',
	'color',
	'checkbox',
	'radio',
	'file',
	'submit',
	'image',
	'reset',
	'button',
]);

/**
 * The selection as anchor and focus. One without a direction is anchored on the side opposite
 * `towards`, so extending it that way grows it.
 */
export let inputSelection: (input: HTMLInputElement, towards?: Direction) => SelectionOffsets;

/** EditContext's `updateText()`: replace a range of the value from a native edit. */
export let updateInputText: (input: HTMLInputElement, update: TextUpdate) => void;

/**
 * EditContext's `updateSelection()`: the order of anchor and focus gives the direction. A
 * non-empty selection made this way fires `select`.
 */
export let updateInputSelection: (input: HTMLInputElement, selection: SelectionOffsets) => void;

export let resetInput: (input: HTMLInputElement) => void;

let cloneInput: (input: HTMLInputElement, copy: HTMLInputElement) => void;
let checkedAttributeChanged: (input: HTMLInputElement) => void;

export let radioGroupChanged: (input: HTMLInputElement) => void;

/**
 * Types whose value is their `value` attribute, with what it is when the attribute is missing: the
 * "default" and "default/on" value modes.
 */
const valueModes = new Map<string, string>([
	...['hidden', 'submit', 'image', 'reset', 'button'].map((type) => [type, ''] as const),
	['checkbox', 'on'],
	['radio', 'on'],
]);

/** Input types that a key clicks, and which keys. */
const keysByType = new Map<string, ActivationKeys>([
	['checkbox', { enter: false, space: true }],
	['radio', { enter: false, space: true }],
	...['submit', 'reset', 'button', 'image', 'color', 'file'].map(
		(type) => [type, { enter: true, space: true }] as const,
	),
]);
const NO_KEYS: ActivationKeys = { enter: false, space: false };
const NOTHING: ActivationBehavior = { activate() {} };

export class HTMLInputElement
	extends mixin(HTMLElement, [Disablable, Focusable, FormControl, KeyboardActivation])
	implements Activatable
{
	static {
		// The reset algorithm: drop the dirty value and checkedness, so both follow their attributes.
		resetInput = (input) => {
			input.#storeValue(null);
			input.#dirtyCheckedness = false;
			const end = input.value.length;
			input.#setSelectionRange(end, end, 'none', false);
			input.#setCheckedness(input.defaultChecked);
			input.notify([input]);
		};
		// The cloning steps: the copy keeps the value, checkedness and their dirty flags.
		cloneInput = (input, copy) => {
			copy.#storeValue(input.#value);
			copy.#checkedness = input.#checkedness;
			copy.#dirtyCheckedness = input.#dirtyCheckedness;
			copy.#syncChecked();
		};
		// Until checkedness is dirty, the `checked` attribute sets it.
		checkedAttributeChanged = (input) => {
			if (!input.#dirtyCheckedness) {
				input.#setCheckedness(input.defaultChecked);
			}
		};
		// A checked radio button whose group changed unchecks the rest of its new group.
		radioGroupChanged = (input) => {
			input.#syncChecked();
			input.#uncheckGroup();
		};
		inputSelection = (input, towards = 'forward') => {
			const start = input.selectionStart!;
			const end = input.selectionEnd!;
			const direction = input.#selectionDirection;
			const backward = direction === 'backward' || (direction === 'none' && towards === 'backward');
			return backward ? { anchor: end, focus: start } : { anchor: start, focus: end };
		};
		updateInputText = (input, { rangeStart, rangeEnd, text }) => {
			const value = input.value;
			input.#storeValue(
				input.#sanitizeValue(value.slice(0, rangeStart) + text + value.slice(rangeEnd)),
			);
			input.notify([input]);
		};
		updateInputSelection = (input, { anchor, focus }) => {
			const direction = focus < anchor ? 'backward' : focus > anchor ? 'forward' : 'none';
			input.#setSelectionRange(
				Math.min(anchor, focus),
				Math.max(anchor, focus),
				direction,
				anchor !== focus,
			);
		};
	}

	/** The value once the dirty value flag is set; until then the `value` attribute is. */
	#value: string | null = null;
	#selectionStart = 0;
	#selectionEnd = 0;
	#selectionDirection: SelectionDirection = 'none';
	#selectionChangeQueued = false;

	get type(): string {
		const type = asciiLowercase(this.getAttributeNS(null, 'type') ?? 'text');
		return inputTypes.has(type) ? type : 'text';
	}

	set type(value: string) {
		this.setAttributeNS(null, 'type', value);
	}

	get defaultValue(): string {
		return this.getAttributeNS(null, 'value') ?? '';
	}

	set defaultValue(value: string) {
		this.setAttributeNS(null, 'value', value);
	}

	/**
	 * Most types keep a value of their own once it is set. Buttons and hidden inputs reflect the `value`
	 * attribute instead, and checkboxes and radio buttons too, with a value of `on` when it is missing.
	 * https://html.spec.whatwg.org/multipage/input.html#dom-input-value
	 */
	get value(): string {
		const mode = valueModes.get(this.type);
		if (mode !== undefined) {
			return this.getAttributeNS(null, 'value') ?? mode;
		}
		return this.#value ?? this.#sanitizeValue(this.defaultValue);
	}

	set value(value: string) {
		if (valueModes.has(this.type)) {
			this.setAttributeNS(null, 'value', value === null ? '' : `${value}`);
			return;
		}
		const previous = this.value;
		const next = this.#sanitizeValue(value === null ? '' : `${value}`);
		this.#storeValue(next);
		if (next !== previous) {
			this.#setSelectionRange(next.length, next.length, 'none', false);
			this.notify([this]);
		}
	}

	/** Sets the dirty value, or clears it with null, and tells the stylesheet, which matches `:placeholder-shown` on it. */
	#storeValue(value: string | null): void {
		this.#value = value;
		controlValueChanged(this, value);
	}

	#checkedness = false;
	/** Once checkedness is dirty, the `checked` attribute no longer changes it. */
	#dirtyCheckedness = false;

	get defaultChecked(): boolean {
		return this.hasAttributeNS(null, 'checked');
	}

	set defaultChecked(value: boolean) {
		setBooleanAttribute(this, { name: 'checked', value });
	}

	/**
	 * The input's checkedness. Setting it makes it dirty, so the `checked` attribute stops
	 * changing it, and checking a radio button unchecks the others in its group.
	 * https://html.spec.whatwg.org/multipage/input.html#dom-input-checked
	 */
	get checked(): boolean {
		return this.#checkedness;
	}

	set checked(value: boolean) {
		this.#dirtyCheckedness = true;
		this.#setCheckedness(Boolean(value));
	}

	#setCheckedness(value: boolean): void {
		const previous = this.#checkedness;
		this.#checkedness = value;
		this.#syncChecked();
		this.#uncheckGroup();
		if (value !== previous) {
			this.notify([this]);
		}
	}

	#syncChecked(): void {
		const { type } = this;
		const checked = this.#checkedness && (type === 'checkbox' || type === 'radio');
		if (checked && type === 'radio') {
			markRadioTree(this);
		}
		syncCheckedState(this, checked);
	}

	/**
	 * A checked radio button unchecks the others in its group, without making them dirty.
	 * https://html.spec.whatwg.org/multipage/input.html#radio-button-state-(type=radio)
	 */
	#uncheckGroup(): void {
		if (!this.#checkedness || this.type !== 'radio') {
			return;
		}
		for (const other of radioGroup(this)) {
			if (other !== this && other.#checkedness) {
				other.#checkedness = false;
				other.#syncChecked();
				this.notify([other]);
			}
		}
	}

	#indeterminate = false;

	/** Whether a checkbox shows as neither checked nor unchecked. Only script sets it; a click clears it. */
	get indeterminate(): boolean {
		return this.#indeterminate;
	}

	set indeterminate(value: boolean) {
		value = Boolean(value);
		if (value !== this.#indeterminate) {
			this.#indeterminate = value;
			// The user agent's `indeterminate` state, which `:indeterminate` matches on a checkbox.
			const { states } = getBuiltInInternals(this);
			if (value) {
				states.add('indeterminate');
			} else {
				states.delete('indeterminate');
			}
			this.notify([this]);
		}
	}

	/**
	 * A checkbox toggles and a radio button checks before the click's listeners run, and goes back if
	 * one cancels it; otherwise it fires `input` and `change`. Submit and reset buttons submit or reset
	 * their form owner.
	 * https://html.spec.whatwg.org/multipage/input.html#the-input-element:activation-behaviour
	 */
	[activation](): ActivationBehavior {
		const { type } = this;
		if (type === 'checkbox' || type === 'radio') {
			const checkedness = this.#checkedness;
			const indeterminate = this.#indeterminate;
			let previous: HTMLInputElement | null = null;
			return {
				preActivate: () => {
					if (type === 'checkbox') {
						this.checked = !checkedness;
						this.indeterminate = false;
					} else {
						previous =
							radioGroup(this).find((radio) => radio.#checkedness) ?? (checkedness ? this : null);
						this.checked = true;
					}
				},
				// A listener can change the type; the old checkedness comes back whatever the type is now.
				cancel: () => {
					this.checked = checkedness;
					if (type === 'checkbox') {
						this.indeterminate = indeterminate;
					} else if (
						previous &&
						previous !== this &&
						previous.type === 'radio' &&
						// Compared by name, form and tree rather than group: a listener may have made this
						// input stop being a radio button.
						previous.name === this.name &&
						previous.form === this.form &&
						previous.getRootNode() === this.getRootNode()
					) {
						previous.checked = true;
					}
				},
				activate: () => {
					// A radio button that was already checked hasn't changed, and an input that stopped being
					// a checkbox or radio button fires nothing.
					if (!this.isConnected || this.type !== type || (type === 'radio' && checkedness)) {
						return;
					}
					fireInputAndChange(this);
				},
			};
		}
		if (type === 'submit' || type === 'image' || type === 'reset') {
			return {
				activate: () => {
					const { form } = this;
					if (isActuallyDisabled(this) || !form || !this.isConnected) {
						return;
					}
					if (type === 'reset') {
						form.reset();
					} else {
						submitForm(form, this);
					}
				},
			};
		}
		// Every input has activation behavior, if only to do nothing, so a click on a text field inside a
		// label or summary stays the field's own.
		return NOTHING;
	}

	override [activationKeys](): ActivationKeys {
		return keysByType.get(this.type) ?? NO_KEYS;
	}

	/**
	 * Besides the keys that click it, arrow keys move to and check the next or previous radio button
	 * in a group, and Enter in a field submits its form.
	 */
	override [keyboardDefault](event: KeyboardEvent): boolean {
		const { type } = this;
		const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
		if (type === 'radio' && event.type === 'keydown' && plain) {
			const step = radioSteps.get(event.key);
			if (step) {
				this.#moveInGroup(step, event);
				return true;
			}
		}
		if (
			event.key === 'Enter' &&
			event.type === 'keydown' &&
			plain &&
			!keysByType.get(type)?.enter
		) {
			const { form } = this;
			if (form) {
				implicitlySubmit(form, event);
			}
			return true;
		}
		return super[keyboardDefault](event);
	}

	/** Focus and click the next radio button in this one's group that can take focus, wrapping around. */
	#moveInGroup(step: 1 | -1, event: KeyboardEvent): void {
		const group = radioGroup(this);
		const start = group.indexOf(this);
		for (let offset = 1; offset < group.length; offset++) {
			const next = group[(((start + step * offset) % group.length) + group.length) % group.length]!;
			// Arrows only reach radio buttons that could take focus and are rendered.
			if (isFocusable(next) && !isHidden(next)) {
				next.focus();
				if (this.ownerDocument.activeElement !== next) {
					return;
				}
				const { altKey, ctrlKey, metaKey, shiftKey } = event;
				fireSyntheticClick(next, {
					isTrusted: event.isTrusted,
					modifiers: { altKey, ctrlKey, metaKey, shiftKey },
				});
				return;
			}
		}
	}

	/** Whether a checkbox shows as a switch, which turns on and off rather than being checked. */
	get switch(): boolean {
		return this.hasAttributeNS(null, 'switch');
	}

	set switch(value: boolean) {
		setBooleanAttribute(this, { name: 'switch', value });
	}

	get readOnly(): boolean {
		return this.hasAttributeNS(null, 'readonly');
	}

	set readOnly(value: boolean) {
		setBooleanAttribute(this, { name: 'readonly', value });
	}

	get selectionStart(): number | null {
		return textInputTypes.has(this.type) ? Math.min(this.#selectionStart, this.value.length) : null;
	}

	set selectionStart(value: number | null) {
		const start = (value ?? 0) >>> 0;
		this.setSelectionRange(
			start,
			Math.max(start, this.selectionEnd ?? 0),
			this.#selectionDirection,
		);
	}

	get selectionEnd(): number | null {
		return textInputTypes.has(this.type) ? Math.min(this.#selectionEnd, this.value.length) : null;
	}

	set selectionEnd(value: number | null) {
		this.setSelectionRange(this.selectionStart ?? 0, (value ?? 0) >>> 0, this.#selectionDirection);
	}

	get selectionDirection(): SelectionDirection | null {
		return textInputTypes.has(this.type) ? this.#selectionDirection : null;
	}

	set selectionDirection(value: string | null) {
		this.setSelectionRange(this.selectionStart ?? 0, this.selectionEnd ?? 0, `${value}`);
	}

	setSelectionRange(start: number, end: number, direction = 'none'): void {
		if (arguments.length < 2) {
			throw new TypeError('setSelectionRange requires a start and end');
		}
		start = start >>> 0;
		end = end >>> 0;
		direction = `${direction}`;
		this.#requireTextSelection();
		this.#setSelectionRange(start, end, direction);
	}

	select(): void {
		if (textInputTypes.has(this.type)) {
			this.#setSelectionRange(0, this.value.length);
		}
	}

	setRangeText(replacement: string): void;
	setRangeText(replacement: string, start: number, end: number, mode?: SelectionMode): void;
	setRangeText(
		replacement: string,
		start?: number,
		end?: number,
		mode: SelectionMode = 'preserve',
	): void {
		if (arguments.length === 0 || arguments.length === 2) {
			throw new TypeError(
				'setRangeText requires replacement text and either both endpoints or neither',
			);
		}
		replacement = `${replacement}`;
		start = arguments.length === 1 ? (this.selectionStart ?? 0) : start! >>> 0;
		end = arguments.length === 1 ? (this.selectionEnd ?? 0) : end! >>> 0;
		mode = `${mode}` as SelectionMode;
		if (!['select', 'start', 'end', 'preserve'].includes(mode)) {
			throw new TypeError('Invalid selection mode');
		}
		this.#requireTextSelection();
		const value = this.value;
		this.#storeValue(value);
		if (start > end) {
			throw new DOMException('The start must not be greater than the end', 'IndexSizeError');
		}
		start = Math.min(start, value.length);
		end = Math.min(end, value.length);
		let selectionStart = this.selectionStart!;
		let selectionEnd = this.selectionEnd!;
		this.#storeValue(this.#sanitizeValue(value.slice(0, start) + replacement + value.slice(end)));
		const newEnd = start + replacement.length;
		switch (mode) {
			case 'select':
				selectionStart = start;
				selectionEnd = newEnd;
				break;
			case 'start':
				selectionStart = selectionEnd = start;
				break;
			case 'end':
				selectionStart = selectionEnd = newEnd;
				break;
			case 'preserve': {
				const delta = replacement.length - (end - start);
				if (selectionStart > end) {
					selectionStart += delta;
				} else if (selectionStart > start) {
					selectionStart = start;
				}
				if (selectionEnd > end) {
					selectionEnd += delta;
				} else if (selectionEnd > start) {
					selectionEnd = newEnd;
				}
				break;
			}
		}
		this.#setSelectionRange(selectionStart, selectionEnd);
		if (this.#value !== value) {
			this.notify([this]);
		}
	}

	#requireTextSelection(): void {
		if (!textInputTypes.has(this.type)) {
			throw new DOMException(
				'This input type does not support text selection',
				'InvalidStateError',
			);
		}
	}

	#sanitizeValue(value: string): string {
		if (textInputTypes.has(this.type)) {
			value = value.replace(/[\r\n]/g, '');
		}
		return this.type === 'url' ? value.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '') : value;
	}

	#setSelectionRange(start: number, end: number, direction = 'none', fireSelect = true): void {
		end = Math.min(end, this.value.length);
		start = Math.min(start, end);
		const normalizedDirection =
			direction === 'forward' || direction === 'backward' ? direction : 'none';
		if (
			start === this.#selectionStart &&
			end === this.#selectionEnd &&
			normalizedDirection === this.#selectionDirection
		) {
			return;
		}
		this.#selectionStart = start;
		this.#selectionEnd = end;
		this.#selectionDirection = normalizedDirection;
		this.notify([this]);
		if (fireSelect) {
			setTimeout(() => {
				dispatch(this, { event: new Event('select', { bubbles: true }), isTrusted: true });
			}, 0);
		}
		if (!this.#selectionChangeQueued) {
			this.#selectionChangeQueued = true;
			setTimeout(() => {
				this.#selectionChangeQueued = false;
				dispatch(this, {
					event: new Event('selectionchange', { bubbles: true }),
					isTrusted: true,
				});
			}, 0);
		}
	}
}

const radioSteps = new Map<string, 1 | -1>([
	['ArrowDown', 1],
	['ArrowRight', 1],
	['ArrowUp', -1],
	['ArrowLeft', -1],
]);

/** What a checkbox or radio button fires once a click changed it. */
function fireInputAndChange(input: HTMLInputElement): void {
	dispatch(input, {
		event: new Event('input', { bubbles: true, composed: true }),
		isTrusted: true,
	});
	dispatch(input, { event: new Event('change', { bubbles: true }), isTrusted: true });
}

registerSteps({
	attributeChanged(element, { name, toggled }) {
		if (!(element instanceof HTMLInputElement)) {
			return;
		}
		switch (name) {
			case 'checked':
				if (toggled) checkedAttributeChanged(element);
				break;
			case 'type':
			case 'name':
			case 'form':
				radioGroupChanged(element);
				break;
		}
	},
	inserted: radiosInserted,
	cloned(node, { copy }) {
		if (node instanceof HTMLInputElement) {
			cloneInput(node, copy as HTMLInputElement);
		}
	},
});

/** Whether `element` isn't rendered because it or an ancestor computes to `display: none`. */
function isHidden(element: Element): boolean {
	for (let node: Element | null = element; node; node = node.parentElement) {
		const display = computedStyle(node).get('display');
		if (display?.type === 'keyword' && display.value === 'none') {
			return true;
		}
	}
	return false;
}
