import { asciiLowercase } from '../dom/ascii.ts';
import {
	type Element,
	HTMLElement,
	HTMLInputElement,
	HTMLSelectElement,
	isFocusable,
} from '../dom.ts';
import { HTML_NS, SVG_NS } from '../dom/namespaces.ts';

const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';
import { hasAccessibleName } from './name.ts';

/**
 * The role an element has in the accessibility tree, as WebDriver's Get Computed Role gives it: the
 * first role in its `role` attribute that ARIA defines, or else the role its HTML element maps to. An
 * element with no role of its own is `generic`, and one outside a document has none.
 *
 * This is the first piece of an accessibility tree, which needs each element's role, name and states.
 * https://w3c.github.io/core-aam/#roleMappingComputedRole
 */
export function computedRole(element: Element): string {
	// An element outside a document isn't in any accessibility tree.
	if (!element.isConnected) {
		return '';
	}
	return explicitRole(element) ?? implicitRole(element);
}

/**
 * The first token of the `role` attribute that is a concrete ARIA role, with synonyms folded into
 * the role they stand for. `none` gives way to the element's own role when the element is focusable
 * or has a global ARIA attribute, since assistive technology has to know about it.
 * https://w3c.github.io/aria/#document-handling_author-errors_roles
 */
function explicitRole(element: Element): string | null {
	const value = element.getAttributeNS(null, 'role');
	if (value === null) {
		return null;
	}
	for (const token of value.split(/[\t\n\f\r ]+/)) {
		const role = synonyms.get(asciiLowercase(token)) ?? asciiLowercase(token);
		if (!roles.has(role)) {
			continue;
		}
		if (role === 'none' && presentationConflicts(element)) {
			return null;
		}
		// Landmarks that only count when named fall back to the next token.
		if ((role === 'region' || role === 'form') && !hasAccessibleName(element)) {
			continue;
		}
		return role;
	}
	return null;
}

function presentationConflicts(element: Element): boolean {
	if (element instanceof HTMLElement && isFocusable(element)) {
		return true;
	}
	return globalAttributes.some((name) => element.hasAttributeNS(null, name));
}

/**
 * The role an HTML element maps to without a `role` attribute.
 * https://w3c.github.io/html-aam/#html-element-role-mappings
 */
function implicitRole(element: Element): string {
	if (element.namespaceURI === SVG_NS) {
		return svgRole(element);
	}
	if (element.namespaceURI === MATHML_NS) {
		return element.localName === 'math' ? 'math' : 'generic';
	}
	if (element.namespaceURI !== HTML_NS) {
		return 'generic';
	}
	const has = (name: string): boolean => element.hasAttributeNS(null, name);
	switch (element.localName) {
		case 'a':
		case 'area':
			return has('href') ? 'link' : 'generic';
		case 'aside':
			return scopedToBody(element, { main: false }) || hasAccessibleName(element)
				? 'complementary'
				: 'generic';
		case 'footer':
			return scopedToBody(element, { main: true }) ? 'contentinfo' : 'generic';
		case 'header':
			return scopedToBody(element, { main: true }) ? 'banner' : 'generic';
		case 'form':
			return hasAccessibleName(element) ? 'form' : 'generic';
		case 'section':
			return hasAccessibleName(element) ? 'region' : 'generic';
		case 'img':
			// An image with an empty alt and no other name is decoration.
			return element.getAttributeNS(null, 'alt') === '' &&
				!hasAccessibleName(element, { title: false })
				? 'none'
				: 'image';
		case 'input':
			return element instanceof HTMLInputElement ? inputRole(element) : 'textbox';
		case 'li': {
			// A list item takes its role from the list it is in, and none from a presentational list.
			const parent = element.parentElement;
			const listRole = parent ? computedRole(parent) : null;
			if (listRole === 'none' && parent && isHTML(parent, 'ol', 'ul', 'menu', 'dir')) {
				// A focusable item or one with global ARIA attributes keeps its role all the same.
				return presentationConflicts(element) ? 'listitem' : 'none';
			}
			return listRole === 'list' ? 'listitem' : 'generic';
		}
		case 'option':
			return ['select', 'datalist', 'optgroup'].includes(element.parentElement?.localName ?? '')
				? 'option'
				: 'generic';
		case 'select':
			return element instanceof HTMLSelectElement && !element.multiple && element.size <= 1
				? 'combobox'
				: 'listbox';
		case 'caption':
		case 'thead':
		case 'tbody':
		case 'tfoot':
		case 'tr':
		case 'td':
		case 'th':
			return tablePartRole(element);
		default:
			return elementRoles.get(element.localName) ?? 'generic';
	}
}

/** Input types with a text list become comboboxes; the rest map by type. */
function inputRole(input: HTMLInputElement): string {
	const { type } = input;
	if (type === 'checkbox' && input.hasAttributeNS(null, 'switch')) {
		return 'switch';
	}
	if (textboxTypes.has(type) && hasDatalist(input)) {
		return 'combobox';
	}
	if (textboxTypes.has(type)) {
		return type === 'search' ? 'searchbox' : 'textbox';
	}
	return inputRoles.get(type) ?? 'generic';
}

/** Whether the input's `list` attribute names a datalist in its tree. */
function hasDatalist(input: HTMLInputElement): boolean {
	const id = input.getAttributeNS(null, 'list');
	if (!id) {
		return false;
	}
	const root = input.getRootNode() as { getElementById?: (id: string) => Element | null };
	const list = root.getElementById?.(id);
	return list ? isHTML(list, 'datalist') : false;
}

/**
 * Table parts map to their table roles, gridcells in a grid or treegrid, and to `none` when the
 * table they belong to is presentational, as its parts mean nothing without it.
 * https://w3c.github.io/aria/#presentational-role-inheritance
 */
function tablePartRole(element: Element): string {
	const table = closestHTML(element, 'table');
	const tableRole = table ? computedRole(table) : 'table';
	// An inherited none gives way just as an explicit one does.
	if (tableRole === 'none' && !presentationConflicts(element)) {
		return 'none';
	}
	switch (element.localName) {
		case 'caption':
			return 'caption';
		case 'tr':
			return 'row';
		case 'td':
			return tableRole === 'grid' || tableRole === 'treegrid' ? 'gridcell' : 'cell';
		case 'th':
			return isRowHeader(element) ? 'rowheader' : 'columnheader';
		default:
			return 'rowgroup';
	}
}

/**
 * A header cell heads its row when its scope says so, or with no scope, when it sits outside the table
 * head in a row that also has data cells.
 * https://html.spec.whatwg.org/multipage/tables.html#attr-th-scope
 */
function isRowHeader(th: Element): boolean {
	const scope = asciiLowercase(th.getAttributeNS(null, 'scope') ?? '');
	if (scope === 'row' || scope === 'rowgroup') {
		return true;
	}
	if (scope === 'col' || scope === 'colgroup') {
		return false;
	}
	const row = th.parentElement;
	if (!row || !isHTML(row, 'tr') || (row.parentElement && isHTML(row.parentElement, 'thead'))) {
		return false;
	}
	return [...row.children].some((cell) => isHTML(cell, 'td'));
}

/**
 * The SVG elements SVG-AAM maps to a role of their own; the rest are generic.
 * https://w3c.github.io/svg-aam/#mapping_role_table
 */
function svgRole(element: Element): string {
	switch (element.localName) {
		case 'svg':
			return 'graphics-document';
		case 'a':
			return element.hasAttributeNS(null, 'href') ||
				element.hasAttributeNS('http://www.w3.org/1999/xlink', 'href')
				? 'link'
				: 'group';
		case 'g':
			return hasAccessibleName(element) ? 'group' : 'generic';
		case 'image':
			return 'image';
		default:
			return 'generic';
	}
}

function isHTML(element: Element, ...names: string[]): boolean {
	return element.namespaceURI === HTML_NS && names.includes(element.localName);
}

function closestHTML(element: Element, name: string): Element | null {
	for (let node = element.parentElement; node; node = node.parentElement) {
		if (isHTML(node, name)) {
			return node;
		}
	}
	return null;
}

const textboxTypes = new Set(['text', 'search', 'tel', 'url', 'email']);

const inputRoles = new Map<string, string>([
	['button', 'button'],
	['image', 'button'],
	['reset', 'button'],
	['submit', 'button'],
	['checkbox', 'checkbox'],
	['radio', 'radio'],
	['range', 'slider'],
	['number', 'spinbutton'],
	['hidden', 'none'],
]);

/**
 * Headers and footers are the page's banner and content info only outside sectioning content and
 * `main`, and an aside is complementary outside sectioning content.
 */
function scopedToBody(element: Element, { main }: { main: boolean }): boolean {
	for (let node = element.parentElement; node; node = node.parentElement) {
		if (node.namespaceURI !== HTML_NS) {
			continue;
		}
		if (sectioningContent.has(node.localName) || (main && node.localName === 'main')) {
			return false;
		}
		// An ancestor with a sectioning role scopes it the same way.
		const role = explicitRole(node);
		if (role && (sectioningRoles.has(role) || (main && role === 'main'))) {
			return false;
		}
	}
	return true;
}

const sectioningContent = new Set(['article', 'aside', 'nav', 'section']);
const sectioningRoles = new Set(['article', 'complementary', 'navigation', 'region']);

/** HTML elements whose role doesn't depend on their attributes or context. */
const elementRoles = new Map<string, string>([
	['address', 'group'],
	['article', 'article'],
	['blockquote', 'blockquote'],
	['button', 'button'],
	['code', 'code'],
	['datalist', 'listbox'],
	['dd', 'definition'],
	['del', 'deletion'],
	['details', 'group'],
	['dfn', 'term'],
	['dialog', 'dialog'],
	['dt', 'term'],
	['em', 'emphasis'],
	['fieldset', 'group'],
	['figcaption', 'caption'],
	['figure', 'figure'],
	['h1', 'heading'],
	['h2', 'heading'],
	['h3', 'heading'],
	['h4', 'heading'],
	['h5', 'heading'],
	['h6', 'heading'],
	['hgroup', 'group'],
	['hr', 'separator'],
	['ins', 'insertion'],
	['main', 'main'],
	['mark', 'mark'],
	['menu', 'list'],
	['dir', 'list'],
	['meter', 'meter'],
	['nav', 'navigation'],
	['ol', 'list'],
	['optgroup', 'group'],
	['output', 'status'],
	['p', 'paragraph'],
	['progress', 'progressbar'],
	['s', 'deletion'],
	['search', 'search'],
	['strong', 'strong'],
	['sub', 'subscript'],
	['sup', 'superscript'],
	['table', 'table'],
	['textarea', 'textbox'],
	['time', 'time'],
	['ul', 'list'],
]);

/** Roles ARIA keeps under an older name, and the role each stands for. */
const synonyms = new Map([
	['img', 'image'],
	['presentation', 'none'],
	['directory', 'list'],
]);

/** The concrete roles of WAI-ARIA 1.3, Graphics ARIA and DPUB-ARIA. Abstract roles are left out. */
const roles = new Set([
	'alert',
	'alertdialog',
	'application',
	'article',
	'banner',
	'blockquote',
	'button',
	'caption',
	'cell',
	'checkbox',
	'code',
	'columnheader',
	'combobox',
	'comment',
	'complementary',
	'contentinfo',
	'definition',
	'deletion',
	'dialog',
	'document',
	'emphasis',
	'feed',
	'figure',
	'form',
	'generic',
	'grid',
	'gridcell',
	'group',
	'heading',
	'image',
	'insertion',
	'link',
	'list',
	'listbox',
	'listitem',
	'log',
	'main',
	'mark',
	'marquee',
	'math',
	'menu',
	'menubar',
	'menuitem',
	'menuitemcheckbox',
	'menuitemradio',
	'meter',
	'navigation',
	'none',
	'note',
	'option',
	'paragraph',
	'progressbar',
	'radio',
	'radiogroup',
	'region',
	'row',
	'rowgroup',
	'rowheader',
	'scrollbar',
	'search',
	'searchbox',
	'sectionfooter',
	'sectionheader',
	'separator',
	'slider',
	'spinbutton',
	'status',
	'strong',
	'subscript',
	'suggestion',
	'superscript',
	'switch',
	'tab',
	'table',
	'tablist',
	'tabpanel',
	'term',
	'textbox',
	'time',
	'timer',
	'toolbar',
	'tooltip',
	'tree',
	'treegrid',
	'treeitem',
	'graphics-document',
	'graphics-object',
	'graphics-symbol',
	...[
		'abstract',
		'acknowledgments',
		'afterword',
		'appendix',
		'backlink',
		'biblioentry',
		'bibliography',
		'biblioref',
		'chapter',
		'colophon',
		'conclusion',
		'cover',
		'credit',
		'credits',
		'dedication',
		'endnote',
		'endnotes',
		'epigraph',
		'epilogue',
		'errata',
		'example',
		'footnote',
		'foreword',
		'glossary',
		'glossref',
		'index',
		'introduction',
		'noteref',
		'notice',
		'pagebreak',
		'pagefooter',
		'pageheader',
		'pagelist',
		'part',
		'preface',
		'prologue',
		'pullquote',
		'qna',
		'subtitle',
		'tip',
		'toc',
	].map((role) => `doc-${role}`),
]);

/** ARIA attributes any element can take, which make `role=none` give way. */
const globalAttributes = [
	'aria-atomic',
	'aria-braillelabel',
	'aria-brailleroledescription',
	'aria-busy',
	'aria-controls',
	'aria-current',
	'aria-describedby',
	'aria-description',
	'aria-details',
	'aria-disabled',
	'aria-dropeffect',
	'aria-flowto',
	'aria-grabbed',
	'aria-hidden',
	'aria-keyshortcuts',
	'aria-label',
	'aria-labelledby',
	'aria-live',
	'aria-owns',
	'aria-relevant',
	'aria-roledescription',
];
