import type { Options } from 'css-select';
import { compile as compileSelector, selectAll, selectOne } from 'css-select';
import { Element, getActiveElement, HTMLOptionElement, Node } from './dom.ts';
import { hasUserAgentState } from './element-state.ts';

type Adapter = NonNullable<Options<Node, Element>['adapter']>;

const adapter: Adapter = {
	isTag(node): node is Element {
		return node instanceof Element;
	},

	getAttributeValue(element, name): string | undefined {
		return element.getAttributeNS(null, name) ?? undefined;
	},

	getChildren(node): Node[] {
		return [...node.childNodes];
	},

	getName(element): string {
		return element.localName;
	},

	getParent(node): Node | null {
		return node.parentNode;
	},

	getSiblings(node): Node[] {
		return node.parentNode ? [...node.parentNode.childNodes] : [node];
	},

	getText(node): string {
		const parts: string[] = [];
		const stack = [node];
		while (stack.length > 0) {
			const current = stack.pop()!;
			if (current.nodeType === Node.TEXT_NODE) {
				parts.push(current.nodeValue ?? '');
			}
			for (let index = current.childNodes.length - 1; index >= 0; index--) {
				stack.push(current.childNodes[index]!);
			}
		}
		return parts.join('');
	},

	hasAttrib(element, name): boolean {
		return element.hasAttributeNS(null, name);
	},

	removeSubsets(nodes): Node[] {
		const candidates = new Set(nodes);
		return [...candidates].filter((node) => {
			for (let parent = node.parentNode; parent; parent = parent.parentNode) {
				if (candidates.has(parent)) {
					return false;
				}
			}
			return true;
		});
	},
};

export function compile(selector: string, context?: Node): (node: Node) => boolean {
	if (selector.trim() === '') {
		throw new DOMException('A selector must not be empty', 'SyntaxError');
	}
	try {
		return compileSelector(selector, {
			adapter,
			context,
			relativeSelector: false,
			cacheResults: false,
			pseudos: {
				focus: (element) => hasUserAgentState(element, 'focus'),
				hover: (element) => hasUserAgentState(element, 'hover'),
				// Options match by their selectedness, not the `selected` attribute. css-select resolves
				// its own `checked` alias before a function pseudo, so the alias is replaced by a string.
				checked: ':ui-checked',
				'ui-checked': (element) =>
					element instanceof HTMLOptionElement
						? element.selected
						: element.localName === 'input' &&
							/^(checkbox|radio)$/i.test(element.getAttributeNS(null, 'type') ?? '') &&
							element.hasAttributeNS(null, 'checked'),
				// Focused elements always indicate focus in the terminal.
				'focus-visible': ':focus',
				'focus-within': (element) => element.contains(getActiveElement(element.ownerDocument)),
			},
		});
	} catch (error) {
		throw new DOMException(
			error instanceof Error ? error.message : 'Invalid selector',
			'SyntaxError',
		);
	}
}

export function findElement(
	nodes: Node[],
	predicate: (element: Element) => boolean,
): Element | null {
	return selectOne(predicate, nodes, { adapter, xmlMode: true });
}

export function findElements(nodes: Node[], predicate: (element: Element) => boolean): Element[] {
	return selectAll(predicate, nodes, { adapter, xmlMode: true });
}

type Query = { selector: string; scope?: Node | null };

export function querySelector(root: Node, { selector, scope }: Query): Element | null {
	const query = compile(selector, scope ?? root);
	return selectOne(query, [...root.childNodes], { adapter });
}

export function querySelectorAll(root: Node, { selector, scope }: Query): Element[] {
	const query = compile(selector, scope ?? root);
	return selectAll(query, [...root.childNodes], { adapter });
}
