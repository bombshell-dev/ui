import { compile } from './css-select.ts';
import { HTML_NS, type Element, type Node } from './dom.ts';
import { StyleDeclaration, type StyleValues } from './style.ts';

/** The built-in stylesheet. Rules apply in source order, before inline styles. */
const stylesheet: Record<string, string> = {
	span: 'display: inline',
};

interface Rule {
	matches: (node: Node) => boolean;
	values: Readonly<Partial<StyleValues>>;
}

/** Rules grouped by the tag name their selector starts with. */
const rules = new Map<string, Rule[]>();

for (const [selector, cssText] of Object.entries(stylesheet)) {
	const tag = /^[a-z][a-z0-9-]*/.exec(selector)?.[0];
	if (tag === undefined) {
		throw new DOMException(
			`User-agent selector must start with a tag name: ${selector}`,
			'SyntaxError',
		);
	}
	const declaration = new StyleDeclaration();
	declaration.cssText = cssText;
	const tagRules = rules.get(tag) ?? [];
	tagRules.push({ matches: compile(selector), values: declaration.values });
	rules.set(tag, tagRules);
}

const none: Readonly<Partial<StyleValues>> = Object.freeze({});

/** Returns the merged values of the user-agent rules that match an HTML element. */
export function userAgentStyles(element: Element): Readonly<Partial<StyleValues>> {
	const tagRules = rules.get(element.localName);
	if (tagRules === undefined || element.namespaceURI !== HTML_NS) {
		return none;
	}
	const values: Partial<StyleValues> = {};
	for (const rule of tagRules) {
		if (rule.matches(element)) {
			Object.assign(values, rule.values);
		}
	}
	return values;
}
