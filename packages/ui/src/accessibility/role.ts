import { asciiLowercase } from '../dom/ascii.ts';
import {
	type Element,
	HTMLElement,
	HTMLInputElement,
	HTMLSelectElement,
	isFocusable,
} from '../dom.ts';
import { HTML_NS } from '../dom/namespaces.ts';
import { hasAccessibleName } from './name.ts';

/**
 * The role an element has in the accessibility tree, as WebDriver's Get Computed Role gives it: the
 * first role in its `role` attribute that ARIA defines, or else the role its HTML element maps to. An
 * element with no role of its own is `generic`.
 *
 * This is the first piece of an accessibility tree, which needs each element's role, name and states.
 * https://w3c.github.io/core-aam/#roleMappingComputedRole
 */
export function computedRole(element: Element): string {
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
	if (element.namespaceURI !== HTML_NS) {
		return element.localName === 'svg' ? 'graphics-document' : 'generic';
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
		case 'li':
			return ['ol', 'ul', 'menu'].includes(element.parentElement?.localName ?? '')
				? 'listitem'
				: 'generic';
		case 'option':
			return ['select', 'datalist', 'optgroup'].includes(element.parentElement?.localName ?? '')
				? 'option'
				: 'generic';
		case 'select':
			return element instanceof HTMLSelectElement && !element.multiple && element.size <= 1
				? 'combobox'
				: 'listbox';
		case 'td':
			return 'cell';
		case 'th':
			return has('scope') && asciiLowercase(element.getAttributeNS(null, 'scope')!) === 'row'
				? 'rowheader'
				: 'columnheader';
		default:
			return elementRoles.get(element.localName) ?? 'generic';
	}
}

/** Input types with a text list become comboboxes; the rest map by type. */
function inputRole(input: HTMLInputElement): string {
	const { type } = input;
	if (input.hasAttributeNS(null, 'list') && textboxTypes.has(type)) {
		return 'combobox';
	}
	if (textboxTypes.has(type)) {
		return type === 'search' ? 'searchbox' : 'textbox';
	}
	return inputRoles.get(type) ?? 'generic';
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
	}
	return true;
}

const sectioningContent = new Set(['article', 'aside', 'nav', 'section']);

/** HTML elements whose role doesn't depend on their attributes or context. */
const elementRoles = new Map<string, string>([
	['address', 'group'],
	['article', 'article'],
	['blockquote', 'blockquote'],
	['button', 'button'],
	['caption', 'caption'],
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
	['math', 'math'],
	['menu', 'list'],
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
	['tbody', 'rowgroup'],
	['textarea', 'textbox'],
	['tfoot', 'rowgroup'],
	['thead', 'rowgroup'],
	['time', 'time'],
	['tr', 'row'],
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
	'aria-errormessage',
	'aria-flowto',
	'aria-grabbed',
	'aria-haspopup',
	'aria-hidden',
	'aria-invalid',
	'aria-keyshortcuts',
	'aria-label',
	'aria-labelledby',
	'aria-live',
	'aria-owns',
	'aria-relevant',
	'aria-roledescription',
];
