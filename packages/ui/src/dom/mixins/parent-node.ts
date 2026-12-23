/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import { querySelector, querySelectorAll } from '../css-select.ts';
import { Document, Element, type Node, nodeDocument } from '../../dom.ts';
import { convertNodesIntoNode, replaceAll } from '../insertion.ts';
import { HTMLCollection } from '../html-collection.ts';
import { type Constructor, createMixin } from './mixin.ts';

export interface ParentNode extends Node {
	readonly children: HTMLCollection;
	readonly firstElementChild: Element | null;
	readonly lastElementChild: Element | null;
	readonly childElementCount: number;
	querySelector(selector: string): Element | null;
	querySelectorAll(selector: string): Element[];
	append(...nodes: (Node | string)[]): void;
	prepend(...nodes: (Node | string)[]): void;
	replaceChildren(...nodes: (Node | string)[]): void;
}

export const ParentNode = createMixin<ParentNode, Constructor<Node>>((Base) => {
	abstract class ParentNodeMixin extends Base {
		#children?: HTMLCollection;

		get children(): HTMLCollection {
			return (this.#children ??= new HTMLCollection(() =>
				this.childNodes.filter((node) => node instanceof Element),
			));
		}

		get firstElementChild(): Element | null {
			return this.childNodes.find((node) => node instanceof Element) ?? null;
		}

		get lastElementChild(): Element | null {
			return this.childNodes.findLast((node) => node instanceof Element) ?? null;
		}

		get childElementCount(): number {
			return this.children.length;
		}

		querySelector(selector: string): Element | null {
			if (arguments.length === 0) {
				throw new TypeError('querySelector requires a selector');
			}
			return querySelector(this, {
				selector: `${selector}`,
				scope: this instanceof Document ? this.documentElement : this,
			});
		}

		querySelectorAll(selector: string): Element[] {
			if (arguments.length === 0) {
				throw new TypeError('querySelectorAll requires a selector');
			}
			return querySelectorAll(this, {
				selector: `${selector}`,
				scope: this instanceof Document ? this.documentElement : this,
			});
		}

		append(...nodes: (Node | string)[]): void {
			this.appendChild(convertNodesIntoNode(nodeDocument(this)!, nodes));
		}

		prepend(...nodes: (Node | string)[]): void {
			this.insertBefore(convertNodesIntoNode(nodeDocument(this)!, nodes), this.firstChild);
		}

		replaceChildren(...nodes: (Node | string)[]): void {
			replaceAll(this, convertNodesIntoNode(nodeDocument(this)!, nodes));
		}
	}
	return ParentNodeMixin;
});
