import type { Node } from '../dom.ts';

/**
 * A document's selection. A terminal leaves selecting text to the terminal itself, so the
 * document never has a range: text controls keep their own selection (`selectionStart`).
 */
export class Selection {
	get anchorNode(): Node | null {
		return null;
	}

	get anchorOffset(): number {
		return 0;
	}

	get focusNode(): Node | null {
		return null;
	}

	get focusOffset(): number {
		return 0;
	}

	get isCollapsed(): boolean {
		return true;
	}

	get rangeCount(): number {
		return 0;
	}

	get type(): string {
		return 'None';
	}

	get direction(): string {
		return 'none';
	}

	getRangeAt(_index: number): never {
		throw new DOMException('The selection has no ranges', 'IndexSizeError');
	}

	removeAllRanges(): void {}

	empty(): void {}

	collapse(_node: Node | null, _offset?: number): void {}

	setPosition(_node: Node | null, _offset?: number): void {}

	containsNode(_node: Node, _allowPartialContainment = false): boolean {
		return false;
	}

	toString(): string {
		return '';
	}
}

const selections = new WeakMap<object, Selection>();

/** The one Selection a document hands out. */
export function getSelection(document: object): Selection {
	let selection = selections.get(document);
	if (!selection) {
		selection = new Selection();
		selections.set(document, selection);
	}
	return selection;
}
