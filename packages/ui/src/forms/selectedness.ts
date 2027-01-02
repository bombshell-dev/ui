import {
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLSelectElement,
	type Node,
	optionState,
} from '../dom.ts';
import { registerSteps } from '../dom/steps.ts';
import { syncCheckedState } from './checked-state.ts';
import { isActuallyDisabled } from './disabled.ts';

function writeSelectedness(option: HTMLOptionElement, value: boolean): void {
	optionState(option).selectedness = value;
	syncCheckedState(option, value);
	if (value) {
		const select = owningSelect(option);
		if (select) selectedOptionHints.set(select, option);
	}
}

/** The last option known to be selected in each select, so most option changes skip a full scan. */
const selectedOptionHints = new WeakMap<HTMLSelectElement, HTMLOptionElement>();

/** Whether `select` still has the selected option it last recorded. */
function hasSelectedOptionHint(select: HTMLSelectElement): boolean {
	const option = selectedOptionHints.get(select);
	return option !== undefined && selectedness(option) && owningSelect(option) === select;
}

/** The select's reset algorithm: every option goes back to its `selected` attribute. */
export function resetSelect(select: HTMLSelectElement): void {
	for (const option of listOfOptions(select)) {
		optionState(option).dirty = false;
		writeSelectedness(option, option.hasAttributeNS(null, 'selected'));
	}
	updateSelectedness(select);
	select.ownerDocument.notify([select]);
}

export function selectedness(option: HTMLOptionElement): boolean {
	return optionState(option).selectedness;
}

/** Set an option's selectedness; in a single select, a selected option deselects the rest. */
export function setSelectedness(option: HTMLOptionElement, value: boolean): void {
	writeSelectedness(option, value);
	const select = owningSelect(option);
	if (value && select && !select.multiple) {
		for (const other of listOfOptions(select)) {
			if (other !== option) writeSelectedness(other, false);
		}
	}
}

export function listOfOptions(select: HTMLSelectElement): HTMLOptionElement[] {
	const options: HTMLOptionElement[] = [];
	for (const child of select.childNodes) {
		if (child instanceof HTMLOptionElement) {
			options.push(child);
		} else if (child instanceof HTMLOptGroupElement) {
			for (const grandchild of child.childNodes) {
				if (grandchild instanceof HTMLOptionElement) options.push(grandchild);
			}
		}
	}
	return options;
}

export function owningSelect(option: HTMLOptionElement): HTMLSelectElement | null {
	return selectListing(option.parentNode);
}

/** The select whose list of options includes the option children of `parent`. */
function selectListing(parent: Node | null): HTMLSelectElement | null {
	if (parent instanceof HTMLSelectElement) return parent;
	if (parent instanceof HTMLOptGroupElement && parent.parentNode instanceof HTMLSelectElement) {
		return parent.parentNode;
	}
	return null;
}

/** The selectedness setting algorithm, which a select runs when asked for a reset. */
export function updateSelectedness(select: HTMLSelectElement): void {
	if (select.multiple) return;
	const options = listOfOptions(select);
	const selected = options.filter((option) => selectedness(option));
	const displaySize = select.size || 1;
	if (selected.length === 0 && displaySize === 1) {
		const first = options.find((option) => !isActuallyDisabled(option));
		if (first) writeSelectedness(first, true);
	} else if (selected.length > 1) {
		for (const option of selected.slice(0, -1)) writeSelectedness(option, false);
	}
}

/** Run after a child is inserted into or removed from `parent`: a select's list of options may have changed. */
function optionsChanged(
	parent: Node,
	{ child, inserted }: { child: Node; inserted: boolean },
): void {
	const select = selectListing(parent);
	if (!select || !(child instanceof HTMLOptionElement || child instanceof HTMLOptGroupElement)) {
		return;
	}
	if (select.multiple) {
		return;
	}
	const options =
		child instanceof HTMLOptionElement
			? [child]
			: child.childNodes.filter((node) => node instanceof HTMLOptionElement);
	const last = inserted ? options.findLast((option) => selectedness(option)) : undefined;
	if (last) {
		setSelectedness(last, true);
		return;
	}
	// When unselected options come or go, the selectedness setting algorithm only acts on a
	// drop-down that has no selected option left.
	if ((select.size || 1) === 1 && !hasSelectedOptionHint(select)) {
		updateSelectedness(select);
	}
}

registerSteps({
	attributeChanged(element, { name, value, toggled }) {
		switch (name) {
			case 'selected':
				if (toggled && element instanceof HTMLOptionElement && !optionState(element).dirty) {
					setSelectedness(element, value !== null);
					const select = owningSelect(element);
					if (select) updateSelectedness(select);
				}
				break;
			case 'multiple':
			case 'size':
				if (element instanceof HTMLSelectElement) updateSelectedness(element);
				break;
		}
	},
	inserted(node) {
		optionsChanged(node.parentNode!, { child: node, inserted: true });
	},
	removed(node, parent) {
		optionsChanged(parent, { child: node, inserted: false });
	},
	moved(node, oldParent) {
		optionsChanged(oldParent, { child: node, inserted: false });
		optionsChanged(node.parentNode!, { child: node, inserted: true });
	},
});
