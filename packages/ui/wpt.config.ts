import type { WPTConfig } from '@bomb.sh/web-platform-tests/config';
import {
	createHTMLDocument,
	isFocusable,
	KeyboardEvent,
	Attr,
	CDATASection,
	CharacterData,
	Comment,
	Document,
	DocumentFragment,
	DocumentType,
	Element,
	HTMLBodyElement,
	HTMLAnchorElement,
	HTMLButtonElement,
	HTMLDetailsElement,
	HTMLDivElement,
	HTMLElement,
	HTMLFormElement,
	HTMLHeadElement,
	HTMLHtmlElement,
	HTMLInputElement,
	HTMLLabelElement,
	HTMLOptGroupElement,
	HTMLOptionElement,
	HTMLParagraphElement,
	HTMLSelectElement,
	HTMLSpanElement,
	HTMLStyleElement,
	HTMLTemplateElement,
	HTMLTitleElement,
	HTMLUnknownElement,
	InputEvent,
	Node,
	ProcessingInstruction,
	SubmitEvent,
	Text,
	ToggleEvent,
	XMLDocument,
} from './src/dom.ts';
import { NamedNodeMap } from './src/dom/attributes/named-node-map.ts';
import { HTMLCollection } from './src/dom/html-collection.ts';
import { StyleDeclaration } from './src/css/style.ts';
import {
	CSSConditionRule,
	CSSContainerRule,
	CSSFontFaceRule,
	CSSGroupingRule,
	CSSImportRule,
	CSSKeyframeRule,
	CSSKeyframesRule,
	CSSLayerBlockRule,
	CSSLayerStatementRule,
	CSSMediaRule,
	CSSNamespaceRule,
	CSSNestedDeclarations,
	CSSPageRule,
	CSSRule,
	CSSRuleList,
	CSSScopeRule,
	CSSStartingStyleRule,
	CSSStyleRule,
	CSSSupportsRule,
} from './src/css/css-rules.ts';
import { CSSStyleSheet, MediaList, StyleSheetList } from './src/css/style-sheet.ts';
import { dispatch } from './src/events/event-target.ts';
import { Window } from './src/window/window.ts';
import { DOMStringMap } from './src/dom/attributes/dom-string-map.ts';
import { DOMTokenList } from './src/dom/attributes/dom-token-list.ts';
import { DOMParser } from './src/parsing/dom-parser.ts';
import { createNativeDispatch } from './src/events/native-dispatch.ts';
import { MouseEvent, PointerEvent, UIEvent, WheelEvent } from './src/events/ui-events.ts';
import { RenderApi } from './src/terminal/render.ts';
import { MutationObserver, MutationRecord } from './src/dom/mutation-observer.ts';
import { fps } from './src/terminal/frame-clock.ts';
import { NodeFilter, TreeWalker } from './src/dom/traversal.ts';
import { computedRole } from './src/accessibility/role.ts';

// Cases that load a document from a file need an iframe.
const notLoadedFromFile = /^(?!.*(?:from a file|from file|loading a HTML file))/;

const config: WPTConfig<Document> = {
	createWindow(scope) {
		const render = new RenderApi({ clock: fps(60), signal: new AbortController().signal });
		const document = createHTMLDocument((nodes) => render.request(nodes));
		// The fixture represents a visible window; the worker owns its lifetime.
		Object.defineProperty(document, 'hidden', { value: false });
		void (async () => {
			for await (const _changes of render) {
				// Advance frame callbacks without a terminal or layout pass.
			}
		})();
		const window = Object.setPrototypeOf(scope, Window.prototype) as Window;
		return Window.init(window, {
			document,
			requestAnimationFrame: render.requestAnimationFrame.bind(render),
			cancelAnimationFrame: render.cancelAnimationFrame.bind(render),
		});
	},
	dispatchEvent: dispatch,
	createNativeDispatch,
	isFocusable: (element) => element instanceof HTMLElement && isFocusable(element),
	computedRole: (element) => computedRole(element as Element),
	globals: {
		AbortController: globalThis.AbortController,
		Attr,
		CDATASection,
		CharacterData,
		Comment,
		CSSStyleDeclaration: StyleDeclaration,
		CSSConditionRule,
		CSSContainerRule,
		CSSFontFaceRule,
		CSSGroupingRule,
		CSSImportRule,
		CSSKeyframeRule,
		CSSKeyframesRule,
		CSSLayerBlockRule,
		CSSLayerStatementRule,
		CSSMediaRule,
		CSSNamespaceRule,
		CSSNestedDeclarations,
		CSSPageRule,
		CSSRule,
		CSSRuleList,
		CSSScopeRule,
		CSSStartingStyleRule,
		CSSStyleRule,
		CSSSupportsRule,
		CSSStyleSheet,
		CustomEvent: globalThis.CustomEvent,
		Document,
		DocumentFragment,
		DocumentType,
		DOMException: globalThis.DOMException,
		DOMParser,
		DOMStringMap,
		DOMTokenList,
		Element,
		Event: globalThis.Event,
		EventTarget: globalThis.EventTarget,
		HTMLAnchorElement,
		HTMLBodyElement,
		HTMLButtonElement,
		HTMLDetailsElement,
		HTMLDivElement,
		HTMLCollection,
		HTMLElement,
		HTMLFormElement,
		HTMLHeadElement,
		HTMLHtmlElement,
		HTMLInputElement,
		HTMLLabelElement,
		HTMLOptGroupElement,
		HTMLOptionElement,
		HTMLParagraphElement,
		HTMLSelectElement,
		HTMLSpanElement,
		HTMLStyleElement,
		HTMLTemplateElement,
		HTMLTitleElement,
		HTMLUnknownElement,
		InputEvent,
		KeyboardEvent,
		MediaList,
		MouseEvent,
		MutationObserver,
		MutationRecord,
		NamedNodeMap,
		Node,
		NodeFilter,
		PointerEvent,
		ProcessingInstruction,
		StyleSheetList,
		SubmitEvent,
		Text,
		ToggleEvent,
		TreeWalker,
		UIEvent,
		WheelEvent,
		Window,
		XMLDocument,
	},
	include: {
		'css/cssom/CSSGroupingRule-cssRules.html': true,
		'css/cssom/CSSGroupingRule-insertRule.html': true,
		'css/cssom/CSSImportRule-layer-false-positive.html': [
			/^(?!@import with invalid layer\()/,
			// An invalid layer() needs a layer name grammar to fall back to media.
		],
		'css/cssom/CSSImportRule-layer-media.html': true,
		'css/cssom/CSSKeyframeRule-keyText-edge-cases.html': true,
		'css/cssom/CSSKeyframeRule-keyText.html': true,
		'css/cssom/CSSKeyframeRule.html': [
			/^(?!CSSKeyframeRule: style property has \[PutForwards\])/,
			// The other case requires percentage margins in the declaration engine.
		],
		'css/cssom/CSSKeyframesRule-appendRule-invalid.html': true,
		'css/cssom/CSSKeyframesRule-appendRule-multiple.html': true,
		'css/cssom/CSSKeyframesRule-deleteRule-detach.html': true,
		'css/cssom/CSSKeyframesRule-indexed-getter.html': true,
		'css/cssom/CSSKeyframesRule.html': true,
		'css/cssom/CSSNamespaceRule.html': true,
		'css/cssom/CSSRule-type.html': [
			/^(?!CSSCounterStyleRule\.type)/,
			// ui keeps @counter-style as text, without an interface.
		],
		'css/cssom/CSSRuleList.html': true,
		'css/cssom/CSSStyleRule-selectorText-setter.html': true,
		'css/cssom/CSSStyleRule.html': true,
		'css/cssom/CSSStyleSheet-constructable-replace-thenable.html': true,
		'css/cssom/CSSStyleSheet-constructable-replaceSync-detached.html': true,
		'css/cssom/CSSStyleSheet-replace-detach-old-rules.html': true,
		'css/cssom/CSSStyleSheet-replace-parse-errors.html': true,
		'css/cssom/CSSStyleSheet.html': true,
		'css/cssom/insertRule-font-face.html': true,
		'css/cssom/insertRule-import-no-index.html': true,
		'css/cssom/insertRule-namespace-after-import.html': true,
		'css/cssom/insertRule-namespace-no-index.html': true,
		'css/cssom/insertRule-no-index.html': true,
		'css/cssom/serialize-media-rule.html': [
			/^(?!type - no features - character case normalization$|type - omission of all$|features - character case normalization$)/,
			// Other cases require media query serialization, which @bomb.sh/css doesn't offer.
		],
		'css/cssom/serialize-namespaced-type-selectors.html': [
			/^(?!.*(?:any namespace|equal to default namespace)|Universal selector followed by)/,
			// Other cases require selector serialization, which @bomb.sh/css doesn't offer.
		],
		'css/cssom/serialize-whitespace.html': true,
		'css/cssom/style-sheet-interfaces-002.html': true,
		'css/cssom/stylesheet-title.html': [
			'StyleSheet.title',
			// The other case requires getComputedStyle.
		],
		'css/cssom/StyleSheet-properties.html': [
			/^<style>: (?!cssRules)/,
			// Other cases require cssRules, link elements or @import.
		],
		'css/cssom/style-sheet-interfaces-001.html': [
			'disabled attribute getter/setter',
			// Other cases require cssRules, link elements or @import.
		],
		'dom/nodes/Element-insertAdjacentElement.html': [
			/^(?!Adding more than one child to document)/,
			// Inserting a second document element requires pre-insertion validity checks.
		],
		'dom/nodes/Element-insertAdjacentText.html': [
			/^(?!Adding more than one child to document)/,
			// Inserting a second document element requires pre-insertion validity checks.
		],
		'dom/nodes/insert-adjacent.html': [
			/^insertAdjacent(?:Element|Text)\(/,
			// Other cases require brand checks on the receiver.
		],
		'html/semantics/document-metadata/the-style-element/historical.html': true,
		'html/semantics/document-metadata/the-style-element/mutations.window.js': [
			'Mutating the style element: inserting a Comment node',
			'Mutating the style element: removing a Comment node',
			'Mutating the style element: inserting an empty DocumentFragment node',
			// Other cases require CharacterData.appendData and Node.normalize.
		],
		'html/semantics/document-metadata/the-style-element/no-browsing-context.html': [
			'Inserting an importing style without a browsing context does not throw',
			// The other case requires getComputedStyle.
		],
		'html/semantics/document-metadata/the-style-element/non-parser-created-doc.html': true,
		'html/semantics/document-metadata/the-style-element/sheet-with-disconnected-style.html': true,
		'html/semantics/document-metadata/the-style-element/sheet-with-empty-style.html': true,
		'html/semantics/document-metadata/the-style-element/style_non_matching_media.html': true,
		'html/semantics/document-metadata/the-style-element/style_type_change.html': [
			'Check initial styleSheets length type',
			// Other cases require getComputedStyle.
		],
		// style_disabled, style_media, style_media_change and style_type_html require getComputedStyle, and the
		// load and error event cases require event handler content attributes.
		'html/webappapis/animation-frames/callback-handle.html': true,
		'html/webappapis/animation-frames/callback-invoked.html': true,
		'html/webappapis/animation-frames/callback-multicalls.html': true,
		'html/webappapis/animation-frames/callback-timestamp.html': true,
		'html/webappapis/animation-frames/cancel-invoked.html': true,
		'html/webappapis/animation-frames/cancel-pending.html': true,
		'html/webappapis/animation-frames/nested-raf-not-sync.html': true,
		'html/webappapis/animation-frames/no-interference-timers.html': true,
		'html/webappapis/animation-frames/same-dispatch-time.html': true,
		// Other animation-frame cases require exception reporting, iframe realms,
		// innerText, or manual interaction.
		'infrastructure/testdriver/actions/pause.html': true,
		'uievents/keyboard/keyboardevent-legacy.html': true,
		'uievents/constructors/event-getmodifierstate.html': [
			'KeyboardEvent.getModifierState() returns false for every modifier when none are set',
			"KeyboardEvent.getModifierState('Control') reflects ctrlKey in isolation",
			"KeyboardEvent.getModifierState('Shift') reflects shiftKey in isolation",
			"KeyboardEvent.getModifierState('Alt') reflects altKey in isolation",
			"KeyboardEvent.getModifierState('Meta') reflects metaKey in isolation",
			'MouseEvent.getModifierState() returns false for every modifier when none are set',
			"MouseEvent.getModifierState('Control') reflects ctrlKey in isolation",
			"MouseEvent.getModifierState('Shift') reflects shiftKey in isolation",
			"MouseEvent.getModifierState('Alt') reflects altKey in isolation",
			"MouseEvent.getModifierState('Meta') reflects metaKey in isolation",
			// Other cases require AltGraph/CapsLock modifiers.
		],
		'dom/events/KeyEvent-initKeyEvent.html': [
			"KeyboardEvent.initKeyEvent shouldn't be defined (created by constructor)",
			"KeyboardEvent.prototype.initKeyEvent shouldn't be defined",
			// The legacy construction case requires KeyboardEvent factory support.
		],
		'dom/events/Event-timestamp-high-resolution.html': [
			/^Constructed (?:KeyboardEvent|MouseEvent|WheelEvent) timestamp /,
			// FocusEvent is not exposed by this fixture.
		],
		'css/selectors/child-indexed-pseudo-class.html': [
			/^Expected (?:HTML|DIV) element (?!.*\(n\))/,
			// Bare (n) selectors remain unsupported.
		],
		'css/selectors/focus-in-focus-event-001.html': true,
		'css/selectors/focus-in-focusin-event-001.html': true,
		'css/selectors/focus-within.html': true,
		'dom/nodes/Element-matches-namespaced-elements.html': [
			'empty string namespace, matches',
			'has a namespace, matches',
			// Wildcard namespace selectors and webkitMatchesSelector remain unsupported.
		],
		'dom/nodes/ParentNode-querySelector-matches.html': true,
		'dom/traversal/NodeFilter-constants.html': true,
		'dom/traversal/TreeWalker-acceptNode-filter.html': true,
		'dom/traversal/TreeWalker-basic.html': true,
		'dom/traversal/TreeWalker-currentNode.html': true,
		'dom/traversal/TreeWalker-nextNode-detached-currentNode.window.js': true,
		'dom/traversal/TreeWalker-previousNodeLastChildReject.html': true,
		'dom/traversal/TreeWalker-previousSiblingLastChildSkip.html': true,
		'dom/traversal/TreeWalker-traversal-reject.html': true,
		'dom/traversal/TreeWalker-traversal-skip-most.html': true,
		'dom/traversal/TreeWalker-traversal-skip.html': true,
		'dom/traversal/TreeWalker-walking-outside-a-tree.html': true,
		'dom/traversal/TreeWalker.html': true,
		'html/syntax/parsing/the-end.html': ['DOMContentLoaded', 'load'],
		'domparsing/DOMParser-parseFromString-html.html': [
			'Parsing of id attribute',
			'contentType',
			'Location value',
			'DOMParser parses HTML tag soup with no problems',
			'DOMParser should handle the content of <noembed> as raw text',
			'DOMParser throws on an invalid enum value',
			'script is found synchronously even when there is a css import',
			'must be parsed with scripting disabled, so noscript works',
			// The compatMode cases need quirks mode.
		],
		'html/semantics/grouping-content/the-p-element/grouping-p.html': true,
		'dom/nodes/MutationObserver-callback-tricky.html': true,
		'dom/nodes/MutationObserver-characterData.html': [
			'characterData Text.data: simple mutation without oldValue',
			'characterData Text.data: simple mutation',
			'characterData/characterDataOldValue alone Text.data: simple mutation',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/MutationObserver-childList.html': [
			'childList Node.nodeValue: no mutation',
			'childList Node.textContent: replace content mutation',
			'childList Node.textContent: no previous content mutation',
			'childList Node.textContent: textContent no mutation',
			'childList Node.textContent: empty string mutation',
			'childList Node.insertBefore: addition mutation',
			'childList Node.insertBefore: removal mutation',
			'childList Node.insertBefore: removal and addition mutations',
			'childList Node.insertBefore: fragment addition mutations',
			'childList Node.insertBefore: fragment removal mutations',
			'childList Node.insertBefore: last child addition mutation',
			'childList Node.appendChild: addition mutation',
			'childList Node.appendChild: removal mutation',
			'childList Node.appendChild: removal and addition mutations',
			'childList Node.appendChild: fragment addition mutations',
			'childList Node.appendChild: fragment removal mutations',
			'childList Node.appendChild: addition outside document tree mutation',
			'childList Node.replaceChild: replacement mutation',
			'childList Node.replaceChild: removal mutation',
			'childList Node.replaceChild: internal replacement mutation',
			'childList Node.replaceChild: self internal replacement mutation',
			'childList ParentNode.replaceChildren: move an existing child',
			'childList ParentNode.replaceChildren: self replacement of only child',
			'childList Node.removeChild: removal mutation',
			// Other cases need Node.normalize() or Range.
		],
		'dom/nodes/MutationObserver-disconnect.html': true,
		'dom/nodes/MutationObserver-document.html': [
			'setup test',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/MutationObserver-overlapping-registrations.html': true,
		'dom/nodes/MutationObserver-sanity.html': true,
		'dom/nodes/MutationObserver-takeRecords.html': [
			'unreachabled test',
			'No more records present',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/ChildNode-after.html': true,
		'dom/nodes/ChildNode-before.html': true,
		'dom/nodes/ChildNode-replaceWith.html': true,
		'dom/nodes/Node-replaceChild.html': [
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' is of a type that can have a parent.",
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' is of a type that can have a parent of the type that 'parent' is.",
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' can be inserted into the document given the kids the document has right now.",
			"If child's parent is not the context node, a NotFoundError exception should be thrown",
			'Replacing a node with its next sibling should work (2 children)',
			'Replacing a node with its next sibling should work (4 children)',
			'Replacing a node with itself should not move the node',
			'If the context node is a document, inserting a new doctype should work.',
			'Replacing the document element with a DocumentFragment containing a single element should work.',
			'Replacing the document element with a DocumentFragment containing a single element and comments should work.',
			'Replacing the document element with a single element should work.',
			'replaceChild should work in the presence of mutation events.',
			'Replacing an element with a DocumentFragment should allow a child of the DocumentFragment to be found by Id.',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/ParentNode-prepend.html': [
			'If node is a host-including inclusive ancestor of parent, then throw a HierarchyRequestError DOMException.',
			'Element.prepend() without any argument, on a parent having no child.',
			'Element.prepend() with null as an argument, on a parent having no child.',
			'Element.prepend() with undefined as an argument, on a parent having no child.',
			'Element.prepend() with only text as an argument, on a parent having no child.',
			'Element.prepend() with only one element as an argument, on a parent having no child.',
			'Element.prepend() with null as an argument, on a parent having a child.',
			'Element.prepend() with one element and text as argument, on a parent having a child.',
			'DocumentFragment.prepend() without any argument, on a parent having no child.',
			'DocumentFragment.prepend() with null as an argument, on a parent having no child.',
			'DocumentFragment.prepend() with undefined as an argument, on a parent having no child.',
			'DocumentFragment.prepend() with only text as an argument, on a parent having no child.',
			'DocumentFragment.prepend() with only one element as an argument, on a parent having no child.',
			'DocumentFragment.prepend() with null as an argument, on a parent having a child.',
			'DocumentFragment.prepend() with one element and text as argument, on a parent having a child.',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/ParentNode-replaceChildren.html': [
			'If node is a host-including inclusive ancestor of parent, then throw a HierarchyRequestError DOMException.',
			'Element.replaceChildren() without any argument, on a parent having no child.',
			'Element.replaceChildren() with null as an argument, on a parent having no child.',
			'Element.replaceChildren() with undefined as an argument, on a parent having no child.',
			'Element.replaceChildren() with only text as an argument, on a parent having no child.',
			'Element.replaceChildren() with only one element as an argument, on a parent having no child.',
			'Element.replaceChildren() without any argument, on a parent having a child.',
			'Element.replaceChildren() with null as an argument, on a parent having a child.',
			'Element.replaceChildren() with one element and text as argument, on a parent having a child.',
			'Element.replaceChildren() should move nodes in the right order',
			'DocumentFragment.replaceChildren() without any argument, on a parent having no child.',
			'DocumentFragment.replaceChildren() with null as an argument, on a parent having no child.',
			'DocumentFragment.replaceChildren() with undefined as an argument, on a parent having no child.',
			'DocumentFragment.replaceChildren() with only text as an argument, on a parent having no child.',
			'DocumentFragment.replaceChildren() with only one element as an argument, on a parent having no child.',
			'DocumentFragment.replaceChildren() without any argument, on a parent having a child.',
			'DocumentFragment.replaceChildren() with null as an argument, on a parent having a child.',
			'DocumentFragment.replaceChildren() with one element and text as argument, on a parent having a child.',
			'DocumentFragment.replaceChildren() should move nodes in the right order',
			'Document.replaceChildren() with an element, replacing an existing doctype and element.',
			'Document.replaceChildren() with a DocumentFragment containing a single element, replacing an existing doctype and element.',
			'Document.replaceChildren() with a doctype, replacing an existing doctype and element.',
			'Document.replaceChildren() without any argument, removing an existing doctype and element.',
			'There should be a MutationRecord for the node removed from another parent node.',
			'There should be MutationRecords for the nodes removed from another parent node.',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'dom/nodes/prepend-on-Document.html': [
			'Document.prepend() without any argument, on a Document having no child.',
			'Document.prepend() with only one element as an argument, on a Document having no child.',
			// Other cases need CharacterData editing methods, pre-insertion validation, XML documents, or transient observers.
		],
		'domparsing/domparser-spurious-attributes.html': true,
		'dom/nodes/Document-contentType/contentType/createDocument.html': true,
		'dom/nodes/Document-contentType/contentType/createHTMLDocument.html': true,
		'domparsing/DOMParser-parseFromString-xml-scripting-support-disabled.html': [
			/^parseFromString as HTML,/,
			// The others need an XML parser.
		],
		'domparsing/style_attribute_html.html': true,
		'domparsing/svg-template.html': true,
		'dom/nodes/ParentNode-querySelector-dupe-id.html': true,
		'dom/nodes/Element-classlist.html': true,
		'html/syntax/parsing/newline-normalization-cr-then-lf.html': true,
		'html/browsers/the-window-object/Document-defaultView.html': [
			'Document in a browsing context',
			'Document created with the Document constructor',
			'Document created with createDocument',
			'Document created with createHTMLDocument',
			'Document created with HTML DOMParser',
			// The XML DOMParser case needs an XML parser.
		],
		'uievents/constructors/inputevent-constructor.html': true,
		'uievents/keyboard/keydown-input-events.html': true,
		// The textInput deletion cases and password-delete-space.html need layout for send_keys.
		// The textInput fixtures also read document.title to name their cases.
		'html/semantics/forms/textfieldselection/selection-readonly-keyboard.tentative.html': [
			'Arrow keys modify caret position in readonly input',
			'Shift+Arrow keys modify selection range in readonly input',
			'Typing and Backspace do not modify value in readonly input',
			// Textarea editing remains unsupported.
		],
		'html/semantics/forms/the-input-element/input-value-dirty-flag.html': [
			'Input value/defaultValue dirty value flag semantics',
			"Input type defaults to 'text' on the property despite no attribute",
			'Setting input type property sets the attribute',
			'Parsed input type attribute is reflected in both property and attribute',
			// Checkedness remains unsupported.
		],
		'html/semantics/forms/the-textarea-element/value-defaultValue-textContent.html': true,
		'html/semantics/forms/the-textarea-element/cloning-steps.html': true,
		'html/semantics/forms/the-textarea-element/textarea-textLength.html': true,
		'html/semantics/forms/the-input-element/text.html': [
			/^Value returns the current value for (text|search)$/,
			/^Setting value changes the current value for (text|search)$/,
			/^Value sanitization algorithm should strip line breaks for (text|search)$/,
		],
		'selection/textcontrols/selectionchange-bubble.html': [
			'selectionchange bubbles from input',
			'selectionchange bubbles from input when focused',
		],
		// selection/textcontrols/selectionchange.html also needs cloneNode() and textarea selection.
		'html/semantics/forms/textfieldselection/selection-not-application.html': true,
		'html/semantics/forms/the-select-element/select-value.html': [
			'options',
			'optgroups',
			'no options',
			// Options nested in other select descendants remain unsupported.
		],
		'html/semantics/forms/form-control-infrastructure/form.html': [
			/^(?:button|fieldset|input|select|textarea)\.form$/,
			/^label(?:-form|-form-form2|-with-control|-for|-for-control-form-in-form|-for-control-form|-in-table)?\.form$/,
			// object and output are not implemented, and the parser's form element pointer is not modelled.
		],
		'html/semantics/forms/form-control-infrastructure/form_attribute.html': [
			/^\[(?:BUTTON|FIELDSET|INPUT|SELECT|TEXTAREA)\] /,
			// object and output are not implemented, and nextElementSibling is missing.
		],
		'html/semantics/forms/form-control-infrastructure/association.window.js': true,
		'html/semantics/forms/resetting-a-form/reset-event.html': true,
		'html/semantics/forms/resetting-a-form/reset-form.html': [
			/^Resetting <(?:input|select|textarea)> by calling the reset\(\) method$/,
			// output and reset buttons remain unsupported.
		],
		'html/semantics/forms/resetting-a-form/reset-form-2.html': true,
		'html/semantics/forms/the-form-element/form-attribute-form-owner.html': [
			'The form attribute only matches null-namespace ID attributes',
			// object and output are not implemented, and shadow roots are not supported.
		],
		'html/semantics/selectors/pseudo-classes/checked-after-clone.html': true,
		'html/semantics/selectors/pseudo-classes/checked-002.html': true,
		'html/semantics/forms/the-select-element/selected-index.html': true,
		'html/semantics/forms/the-select-element/select-ask-for-reset.html': true,
		'html/semantics/forms/the-select-element/select-selectedOptions.html': [
			'.selectedOptions with no selected option',
			'.selectedOptions with one selected option',
			".selectedOptions using the 'multiple' attribute with no selected options",
			".selectedOptions using the 'multiple' attribute with two selected options",
			".selectedOptions without the 'multiple' attribute but more than one selected option should return the last one",
			'.selectedOptions should return `HTMLCollection` instance',
			'.selectedOptions should always return the same value - [SameObject]',
			'.selectedOptions should return the same object after selection changes - [SameObject]',
			// Option() remains unsupported.
		],
		'html/semantics/forms/the-select-element/select-named-getter.html': true,
		'html/semantics/forms/the-select-element/select-remove.html': true,
		'html/semantics/forms/the-select-element/select-multiple.html': true,
		'html/semantics/forms/the-select-element/select-selectedOptions-and-selected.html': true,
		'html/semantics/forms/the-select-element/inserted-or-removed.html': true,
		'html/semantics/forms/the-option-element/option-value.html': true,
		'html/semantics/forms/the-option-element/option-text-spaces.html': true,
		'html/semantics/forms/the-option-element/option-text-setter.html': true,
		'html/semantics/forms/the-option-element/option-label.html': true,
		'html/semantics/forms/the-option-element/option-selected.html': true,
		'html/semantics/forms/the-option-element/option-index.html': true,
		'html/semantics/forms/the-option-element/option-text-label.html': true,
		'html/semantics/forms/textfieldselection/textfieldselection-setSelectionRange.html': [
			/^input /,
			'test of input.setSelectionRange',
		],
		'html/semantics/forms/textfieldselection/textfieldselection-setRangeText.html': [
			/^(?!textarea )/,
			// Textarea selection remains unsupported.
		],
		'html/semantics/forms/textfieldselection/selection-value-interactions.html': [
			'value dirty flag behavior after setRangeText on input not in body',
			'value dirty flag behavior after setRangeText on input in body',
			'value dirty flag behavior after setRangeText on input in body with parsed default value',
			'value dirty flag behavior after setRangeText on focused input',
			'value dirty flag behavior after setRangeText on focused then blurred input',
			'selection is collapsed to the end after changing values on input',
			'selection is not collapsed to the end when value is set to its existing value on input',
			// Textarea selection remains unsupported.
		],
		'html/dom/elements/global-attributes/dataset.html': [
			'HTML elements should have a .dataset',
			"Should return 'undefined' before setting an attribute",
			"Should return 'value' if that's the value",
			"Should return the empty string if that's the value",
			"Should return 'undefined' after removing an attribute",
			'Should not have a .dataset on random elements',
			// SVG and MathML coverage awaits their element interfaces.
		],
		'html/dom/elements/global-attributes/dataset-get.html': true,
		'html/dom/elements/global-attributes/dataset-get-invalid-names.html': true,
		'html/dom/elements/global-attributes/dataset-set.html': true,
		'html/dom/elements/global-attributes/dataset-delete.html': true,
		'html/dom/elements/global-attributes/dataset-enumeration.html': true,
		'html/dom/elements/global-attributes/dataset-prototype.html': true,
		'html/dom/elements/global-attributes/dataset-binding.window.js': true,
		'html/dom/elements/global-attributes/custom-attrs.html': true,
		'html/dom/elements/global-attributes/data_unicode_attr.html': true,
		'dom/collections/domstringmap-supported-property-names.html': true,
		'webidl/ecmascript-binding/legacy-platform-object/GetOwnProperty.html': [
			'[[GetOwnProperty]] with named property getters and setters',
		],
		'webidl/ecmascript-binding/legacy-platform-object/OwnPropertyKeys.html': [
			'must enumerate property names in list order',
		],
		'domparsing/Comment-serialization-double-hyphen.html': true,
		'domparsing/innerhtml-04.html': true,
		'domparsing/innerhtml-06.html': true,
		'domparsing/innerhtml-07.html': true,
		'domparsing/innerhtml-08.html': true,
		'domparsing/innerhtml-li-autoclosing.html': [
			'Adjacent empty li elements in ul produce siblings.',
			'Adjacent empty li elements in ol produce siblings.',
			'Adjacent li elements with text content produce siblings.',
			'Three adjacent li elements produce siblings.',
			'Legitimate li nesting through intervening ul is preserved.',
			'Adjacent li elements produce siblings when ul is nested in div.',
			// The attribute case requires className reflection.
		],
		'html/syntax/parsing/adoption_agency_check_the_end_tag_name.html': true,
		'html/syntax/parsing/cdata-in-integration-point-fragment.html': true,
		'html/syntax/parsing/named-character-references.html': true,
		'html/syntax/parsing/zero.html': [
			/^U\+0000 should vanish /,
			'U+0000 should be dropped in body',
			'U+0000 should get replaced with U+FFFD after markup declaration hyphen',
			// The attribute cases read HTMLElement#title, which is not reflected yet.
		],
		'html/syntax/serializing-html-fragments/initial-linefeed-pre.html': true,
		'html/syntax/serializing-html-fragments/escaping.html': [
			'DOMParser.parseFromString',
			'template.innerHTML',
			'document.implementation.createHTMLDocument and innerHTML',
			// The others need insertAdjacentHTML, document.write, ranges, XMLHttpRequest, or a
			// scripting-enabled document.
		],
		'html/syntax/serializing-html-fragments/outerHTML.html': true,
		'html/syntax/serializing-html-fragments/processing-instructions.html': [
			'PI with empty data',
			'PI with non-empty data',
			// Adopting a PI from an XML document requires an XML parser.
		],
		'html/syntax/serializing-html-fragments/serializing-lt-gt.html': true,
		'html/syntax/serializing-html-fragments/serializing.html': [
			/^(?!(inner|outer)HTML 25 )/,
			// Case 25 expects a scripting-enabled document. @clack/ui documents never run script, so
			// <noscript> text is escaped, as the escaping.html createHTMLDocument case expects.
		],
		'html/semantics/scripting-1/the-template-element/additions-to-the-steps-to-clone-a-node/template-clone-children.html': true,
		'html/semantics/scripting-1/the-template-element/additions-to-the-steps-to-clone-a-node/templates-copy-document-owner.html':
			[
				'ownerDocument of cloned template content is set to template content owner. Test cloning with children',
				'ownerDocument of cloned template content is set to template content owner. Test cloning without children',
				'ownerDocument of cloned template content is set to template content owner. Test cloneNode() with no arguments (false by default)',
				'ownerDocument of cloned template content is set to template content owner. Test cloning nested template',
				// The other case loads a document in an iframe.
			],
		'html/semantics/scripting-1/the-template-element/definitions/template-contents-owner-test-001.html': true,
		'html/semantics/scripting-1/the-template-element/definitions/template-contents.html': [
			'The template contents must be a DocumentFragment (non empty template containing div which is an Element instance)',
			// The others check Symbol.toStringTag, which @clack/ui interfaces don't define, or load
			// documents in iframes.
		],
		'html/semantics/scripting-1/the-template-element/innerhtml-on-templates/innerhtml.html': [
			'innerHTML of template element replaces all referenced by the content attribute',
			'innerHTML of template element replaces all referenced by the content attribute. Test empty HTML string',
			'innerHTML of template element replaces all referenced by the content attribute. Test nested template',
			// The others load documents in iframes.
		],
		'html/semantics/scripting-1/the-template-element/serializing-html-templates/outerhtml.html': true,
		'html/semantics/scripting-1/the-template-element/template-element/content-attribute.html': [
			'Content attribute of template element is read-only. Test empty template',
			'Content attribute of template element is read-only. Test not empty template populated by appendchild()',
			'Content attribute of template element is read-only. Test not empty template populated by innerHTML',
			"Content attribute of template element is read-only. Test that custom content attribute named 'content' doesn't make content IDL attribute writable",
			"Content attribute of template element is read-only. Test that custom content attribute named 'content' doesn't affect content IDL attribute",
			// The others load documents in iframes.
		],
		'html/semantics/scripting-1/the-template-element/template-element/node-document-changes.html': [
			"Changing of template element's node document. Test that ownerDocument of an empty template and its content changes",
			"Changing of template element's node document. Test that ownerDocument of a not empty template and its content changes",
			"Changing of template element's node document. Test that ownerDocument of nested template and its content changes",
			// The others load documents in iframes.
		],
		'html/semantics/scripting-1/the-template-element/template-element/template-as-a-descendant.html': true,
		'html/semantics/scripting-1/the-template-element/template-element/template-content-node-document.html':
			[
				'Node document of the template content attribute must be template contents owner. Nested template element created by createElement',
				'Node document of the template content attribute must be template contents owner. Nested template element created by innerHTML',
				// The others load documents in iframes.
			],
		'html/semantics/scripting-1/the-template-element/template-element/template-content.html': true,
		'html/syntax/parsing/template/additions-to-foster-parenting/template-is-a-foster-parent-element.html': true,
		'html/syntax/parsing/template/additions-to-foster-parenting/template-is-not-a-foster-parent-element.html': true,
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/generating-of-implied-end-tags.html':
			[notLoadedFromFile],
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/ignore-body-token.html': [
			notLoadedFromFile,
		],
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/ignore-frameset-token.html':
			[notLoadedFromFile],
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/ignore-head-token.html': [
			notLoadedFromFile,
		],
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/ignore-html-token.html': [
			notLoadedFromFile,
		],
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/start-tag-body.html': true,
		'html/syntax/parsing/template/additions-to-the-in-body-insertion-mode/template-end-tag-without-start-one.html':
			[notLoadedFromFile],
		'html/syntax/parsing/template/additions-to-the-in-head-insertion-mode/generating-of-implied-end-tags.html':
			[notLoadedFromFile],
		'html/syntax/parsing/template/additions-to-the-in-head-insertion-mode/template-end-tag-without-start-one.html':
			[notLoadedFromFile],
		'html/syntax/parsing/template/appending-to-a-template/template-child-nodes.html': [
			notLoadedFromFile,
		],
		// The clearing-the-stack-back-to-a-given-context cases, start-tag-html.html, end-tag-frameset.html,
		// and end-tag-table.html remain unsupported. template-owner-document.html creates an iframe
		// document outside a test.
		'html/dom/elements/global-attributes/id-name.html': true,
		'html/dom/elements/global-attributes/id-attribute.html': [
			'After setting id via id attribute, getElementById find the element by the new id.',
			"After setting id via id attribute, getElementById doesn't find the element by the old id.",
			'After setting id via setAttribute attribute, getElementById find the element by the new id.',
			"After setting id via setAttribute attribute, getElementById doesn't find the element by the old id.",
			// Preserve the existing ID selection; CSS association requires getComputedStyle().
		],
		'css/css-align/parsing/gap-invalid.html': true,
		'css/css-backgrounds/parsing/border-color-invalid.html': true,
		'css/css-backgrounds/parsing/border-style-invalid.html': true,
		'css/css-backgrounds/parsing/border-style-valid.html': [
			'e.style[\'border-style\'] = "none" should set the property value',
			// Per-side styles and multi-value shorthands are not supported yet.
		],
		'css/css-backgrounds/parsing/border-width-valid.html': [
			'e.style[\'border-top-width\'] = "0px" should set the property value',
			// Other cases require border-width shorthand or keyword widths.
		],
		'css/css-box/parsing/padding-invalid.html': [
			'e.style[\'padding-top\'] = "auto" should not set the property value',
			'e.style[\'padding-bottom\'] = "10px 20px calc(2em + 3ex) auto" should not set the property value',
			'e.style[\'padding-top\'] = "-10px" should not set the property value',
			'e.style[\'padding-right\'] = "-20%" should not set the property value',
			// Remaining cases target padding shorthand or an unknown property.
		],
		'css/css-box/parsing/padding-valid.html': [
			'e.style[\'padding-top\'] = "10px" should set the property value',
			'e.style[\'padding-right\'] = "20px" should set the property value',
			'e.style[\'padding-bottom\'] = "30px" should set the property value',
			'e.style[\'padding-left\'] = "40px" should set the property value',
			// Shorthands, percentages, and calc() remain unsupported.
		],
		'css/css-color/parsing/color-invalid-hex-color.html': true,
		'css/css-color/parsing/color-invalid-hwb.html': true,
		'css/css-color/parsing/color-invalid-lab.html': true,
		'css/css-color/parsing/color-valid.html': [
			'e.style[\'color\'] = "transparent" should set the property value',
			'e.style[\'color\'] = "red" should set the property value',
			'e.style[\'color\'] = "magenta" should set the property value',
			'e.style[\'color\'] = "rgb(2, 3, 4)" should set the property value',
			'e.style[\'color\'] = "rgba(2, 3, 4, 0.5)" should set the property value',
			// Other cases need canonical serialization, currentcolor, or light-dark().
		],
		'css/css-display/parsing/display-invalid.html': true,
		'css/css-display/parsing/display-valid.html': [
			'e.style[\'display\'] = "inline" should set the property value',
			'e.style[\'display\'] = "flex" should set the property value',
			// Other cases need additional display modes or multi-keyword parsing.
		],
		'css/css-flexbox/parsing/flex-direction-valid.html': [
			'e.style[\'flex-direction\'] = "row" should set the property value',
			'e.style[\'flex-direction\'] = "column" should set the property value',
			// Reverse directions require terminal layout support.
		],
		'css/css-flexbox/parsing/flex-direction-invalid.html': true,
		'css/css-text-decor/parsing/text-decoration-color-invalid.html': true,
		'css/css-text-decor/parsing/text-decoration-color-valid.html': true,
		'css/css-text-decor/parsing/text-decoration-invalid.html': true,
		'css/css-text-decor/parsing/text-decoration-line-invalid.html': true,
		'css/css-text-decor/parsing/text-decoration-line-valid.html': [
			'e.style[\'text-decoration-line\'] = "none" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline overline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline line-through overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline underline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline line-through underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through underline overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through overline underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline overline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline blink overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline underline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline blink underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink underline overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink overline underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline line-through blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline blink line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through underline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through blink underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink underline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink line-through underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline line-through blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline blink line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through overline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through blink overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink overline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink line-through overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline overline line-through blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline overline blink line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline line-through overline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline line-through blink overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline blink overline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "underline blink line-through overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline underline line-through blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline underline blink line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline line-through underline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline line-through blink underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline blink underline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "overline blink line-through underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through underline overline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through underline blink overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through overline underline blink" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through overline blink underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through blink underline overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "line-through blink overline underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink underline overline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink underline line-through overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink overline underline line-through" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink overline line-through underline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink line-through underline overline" should set the property value',
			'e.style[\'text-decoration-line\'] = "blink line-through overline underline" should set the property value',
			// spelling-error and grammar-error are not supported.
		],
		'css/css-text-decor/parsing/text-decoration-style-invalid.html': true,
		'css/css-text-decor/parsing/text-decoration-style-valid.html': true,
		'css/css-text-decor/parsing/text-decoration-valid.html': [
			'e.style[\'text-decoration\'] = "none" should set the property value',
			'e.style[\'text-decoration\'] = "line-through" should set the property value',
			'e.style[\'text-decoration\'] = "solid" should set the property value',
			'e.style[\'text-decoration\'] = "currentcolor" should set the property value',
			'e.style[\'text-decoration\'] = "auto" should set the property value',
			'e.style[\'text-decoration\'] = "double overline underline" should set the property value',
			'e.style[\'text-decoration\'] = "underline overline line-through red" should set the property value',
			'e.style[\'text-decoration\'] = "underline overline line-through blink" should set the property value',
			'e.style[\'text-decoration\'] = "underline overline line-through blink red" should set the property value',
			'e.style[\'text-decoration\'] = "rgba(10, 20, 30, 0.4) dotted" should set the property value',
			'e.style[\'text-decoration\'] = "underline dashed green" should set the property value',
			'e.style[\'text-decoration\'] = "underline auto" should set the property value',
			// A thickness is accepted but not kept, so it does not serialize.
		],
		'css/css-text-decor/parsing/text-decoration-shorthand.html': [
			'e.style[\'text-decoration\'] = "overline from-font dotted green" should set text-decoration-color',
			'e.style[\'text-decoration\'] = "overline from-font dotted green" should set text-decoration-line',
			'e.style[\'text-decoration\'] = "overline from-font dotted green" should set text-decoration-style',
			// text-decoration-thickness is not a longhand yet, and CSS.supports() is missing.
		],
		'css/cssom/cssstyledeclaration-properties.html': true,
		'css/cssom/cssstyledeclaration-csstext.html': [
			'uppercase property',
			'uppercase value',
			'overwriting with invalid value',
			'use rgb',
			// Other cases use unsupported properties, shorthands, or computed styles.
		],
		'css/cssom/cssstyledeclaration-csstext-final-delimiter.html': [
			'inline style - text - delimiters - zero declarations',
			// The other cases use the unsupported left and right properties.
		],
		'css/cssom/serialization-CSSDeclaration-with-important.html': [
			"Inline style declaration without whitespace between '!' and 'important'.",
			"Style set dynamically via cssText without whitespace between '!' and 'important'.",
			"Style set dynamically via cssText with whitespace between '!' and 'important'.",
			// The remaining case unlocks once we support background-color.
		],
		'css/cssom/cssstyledeclaration-setter-attr.html': true,
		'dom/events/Event-cancelBubble.html': true,
		'dom/events/Event-defaultPrevented.html': true,
		'dom/events/Event-defaultPrevented-after-dispatch.html': true,
		'dom/events/Event-dispatch-click.html': [
			/^(?!pick the first with activation behavior <a href>$)/,
			// Following a javascript: link needs navigation.
		],
		'dom/events/element-click.html': true,
		'html/semantics/forms/form-submission-0/form-submitters.html': true,
		'html/semantics/forms/form-submission-0/submit-event.html': true,
		'html/semantics/forms/the-button-element/button-click-submits.html': true,
		'html/semantics/forms/the-label-element/label-inside-anchor.html': true,
		'html/semantics/interactive-elements/the-summary-element/anchor-without-link.html': true,
		'dom/events/event-disabled-dynamic.html': true,
		'dom/events/label-default-action.html': true,
		'dom/events/Event-dispatch-click.tentative.html': true,
		'html/semantics/forms/form-submission-0/SubmitEvent.window.js': [
			/^(?!SubmitEvent\.submitter remains set after dispatch in a shadow tree$)/,
			// Needs shadow trees.
		],
		'html/semantics/forms/the-input-element/button.html': [
			/^(?!the element is barred from constraint validation$)/,
			// Needs constraint validation.
		],
		'html/semantics/forms/the-input-element/input-type-button.html': [
			/^(?!label value$)/,
			// Compares offsetWidth, which needs layout.
		],
		'html/semantics/forms/the-input-element/reset.html': [
			/^(?!(the element is barred from constraint validation|reset button resets controls associated with their form using the form element pointer)$)/,
			// These need constraint validation and the form attribute.
		],
		'dom/events/legacy-pre-activation-behavior.window.js': true,
		'dom/events/preventDefault-during-activation-behavior.html': true,
		'html/editing/activation/click.html': true,
		'html/editing/activation/click-bail-on-disabled.html': true,
		'html/semantics/forms/the-button-element/active-onblur.html': true,
		'html/semantics/forms/the-button-element/button-events.html': true,
		'html/semantics/forms/the-button-element/button-type.html': true,
		'html/semantics/forms/the-button-element/button-type-enumerated-ascii-case-insensitive.html': true,
		'html/semantics/forms/the-input-element/checkable-active-onblur.html': true,
		'html/semantics/forms/the-input-element/checkbox.html': true,
		'html/semantics/forms/the-input-element/checkbox-click-events.html': true,
		'html/semantics/forms/the-input-element/input-type-checkbox.html': true,
		'html/semantics/forms/the-input-element/radio.html': [
			/^(?!Radio buttons in an orphan tree should make a group$)/,
			// The orphan-tree case checks validity, which needs constraint validation.
		],
		'html/semantics/forms/the-input-element/radio-click-events.html': true,
		'html/semantics/forms/the-input-element/radio-input-cancel.html': true,
		'html/semantics/forms/the-label-element/proxy-click-to-associated-element.html': true,
		'html/semantics/interactive-elements/the-details-element/toggleEvent.html': [
			/^Adding open to 'details'/,
			// A details parsed with open fires no toggle, since the parser sets attributes without change steps.
		],
		'html/semantics/interactive-elements/the-summary-element/activation-behavior.html': true,
		'html/dom/aria-attribute-reflection.html': true,
		'html/dom/aria-attribute-reflection.tentative.html': true,
		'core-aam/role/roles-contextual.html': true,
		'dpub-aam/role/roles.html': true,
		'graphics-aria/graphics-roles.html': true,
		'html-aam/dir-role.tentative.html': true,
		'html-aam/roles-dynamic-switch.tentative.window.js': true,
		'html-aam/roles-generic.tentative.html': [
			/^(?!(el-li-within-generic-within-list-parent|el-li-orphaned-in-dom-but-owned-by-list-element)$)/,
			// These need list items to see through generic parents and aria-owns.
		],
		'html-aam/roles.tentative.html': true,
		'svg-aam/role/roles-generic.html': true,
		'svg-aam/role/roles.html': true,
		'wai-aria/role/contextual-roles.tentative.html': true,
		'wai-aria/role/empty-container-roles.tentative.html': true,
		'wai-aria/role/roles.tentative.html': true,
		'html-aam/area-role.html': true,
		'html-aam/aside-in-prefixed-article.html': true,
		'html-aam/optgroup-role.tentative.html': true,
		'html-aam/roles.html': true,
		'html-aam/roles-contextual.html': true,
		'html-aam/roles-generic.html': true,
		'html-aam/summary.html': true,
		'html-aam/table-roles.html': true,
		'wai-aria/role/abstract-roles.html': true,
		'wai-aria/role/basic.html': true,
		'wai-aria/role/button-roles.html': true,
		'wai-aria/role/contextual-roles.html': true,
		'wai-aria/role/fallback-roles.html': true,
		'wai-aria/role/form-roles.html': true,
		'wai-aria/role/generic-roles.html': true,
		'wai-aria/role/grid-roles.html': true,
		'wai-aria/role/invalid-roles.html': true,
		'wai-aria/role/list-roles.html': true,
		'wai-aria/role/listbox-roles.html': true,
		'wai-aria/role/menu-roles.html': true,
		'wai-aria/role/region-roles.html': true,
		'wai-aria/role/role_none_conflict_resolution.html': true,
		'wai-aria/role/roles.html': true,
		'wai-aria/role/synonym-roles.html': true,
		'wai-aria/role/tab-roles.html': true,
		'wai-aria/role/table-roles.html': true,
		'wai-aria/role/tree-roles.html': true,
		'dom/events/Event-dispatch-detached-click.html': true,
		'dom/events/Event-dispatch-other-document.html': true,
		'dom/events/Event-dispatch-on-disabled-elements.html': [
			"Can dispatch untrusted 'click' Events at disabled HTML elements.",
			'Can dispatch untrusted Events at disabled HTML elements.',
			'Can dispatch CustomEvents at disabled HTML elements.',
			// Other cases require click(), layout, animation, or pointer input.
		],
		'dom/events/Event-initEvent.html': true,
		'dom/events/Event-propagation.html': true,
		'pointerevents/pointerevent_constructor.html': [
			/^(?!getCoalescedEvents in event$|getPredictedEvents\(\)\[\d\]\.offset[XY]$)/,
			// getCoalescedEvents() is exposed as in a secure context, and offsetX/Y need layout.
		],
		'dom/events/Event-returnValue.html': true,
		'dom/events/Event-subclasses-constructors.html': [
			/^(?:Event|SubclassedEvent|UIEvent|MouseEvent|WheelEvent) constructor /,
			// FocusEvent and CompositionEvent aren't exposed, and KeyboardEvent doesn't inherit UIEvent yet.
		],
		'dom/events/Event-type-empty.html': true,
		'dom/events/Event-type.html': true,
		'dom/events/EventTarget-this-of-listener.html': true,
		'dom/events/EventTarget-constructible.any.js': true,
		'dom/events/EventTarget-removeEventListener.any.js': true,
		'dom/events/passive-by-default-non-node.html': true,
		'dom/events/event-global-replaceable.html': true,
		'dom/events/event-src-element-nullable.html': true,
		'dom/events/window-composed-path.html': true,
		'dom/events/non-cancelable-when-passive/generic-events-stay-cancelable.html': true,
		'dom/events/non-cancelable-when-passive/synthetic-events-cancelable.html': [
			/ with interface (?:Event|WheelEvent) is not cancelable$/,
			// The TouchEvent constructor remains unsupported.
		],
		'uievents/focusevents/blur-relatedTarget.html': true,
		'dom/events/Event-constructors.any.js': true,
		'dom/events/Event-dispatch-order-at-target.html': true,
		'dom/events/Event-init-while-dispatching.html': [
			'Calling initEvent while dispatching.',
			// Legacy initialization methods on specialized event classes remain unsupported.
		],
		'dom/events/Event-stopImmediatePropagation.html': true,
		'dom/events/EventListenerOptions-capture.html': true,
		'dom/events/EventTarget-addEventListener.any.js': true,
		'dom/events/EventTarget-add-remove-listener.any.js': true,
		'dom/events/EventTarget-dispatchEvent.html': [
			'Calling dispatchEvent(null).',
			/^If the event's initialized flag is not set, an InvalidStateError must be thrown \((?:Event|Events|HTMLEvents|SVGEvents)\)\.$/,
			"If the event's dispatch flag is set, an InvalidStateError must be thrown.",
			'Exceptions from event listeners must not be propagated.',
			'Event listeners added during dispatch should be called',
			'Capturing event listeners should be called before non-capturing ones',
			// Other initialized-flag cases require specialized event factories.
		],
		'dom/events/EventTarget-dispatchEvent-returnvalue.html': true,
		'dom/events/AddEventListenerOptions-once.any.js': true,
		'dom/events/AddEventListenerOptions-signal.any.js': true,
		'dom/events/AddEventListenerOptions-passive.any.js': true,
		'dom/events/passive-by-default.html': [
			/ for HTMLDivElement$/,
			/ with \{passive:(?:true|false)\} for /,
			/^touchend listener /,
			// Root/window passive defaults for touchstart, touchmove, wheel, and mousewheel remain unsupported.
		],
		'dom/events/remove-all-listeners.html': true,
		'dom/events/EventListener-handleEvent.html': true,
		'dom/collections/HTMLCollection-detached-root-gc.html': ['children'],
		'dom/collections/HTMLCollection-empty-name.html': [
			'Empty string as a name for Document.getElementsByTagName',
			'Empty string as a name for Element.children',
			// Remaining cases require missing getElements* methods on Document and Element.
		],
		'dom/collections/HTMLCollection-iterator.html': true,
		'dom/collections/HTMLCollection-supported-property-indices.html': true,
		'dom/collections/HTMLCollection-supported-property-names.html': [
			'Object.getOwnPropertyNames on HTMLCollection with non-HTML namespace',
			'Object.getOwnPropertyNames on HTMLCollection with expando object',
			'Trying to set an expando that shadows a named property that gets added later',
			'Trying to set a non-configurable expando that shadows a named property that gets added later',
			// The other cases require named own properties and their descriptors.
		],
		'dom/nodes/Document-getElementById.html': [
			'Calling document.getElementById with an empty string argument.',
			'Calling document.getElementById with a null argument.',
			'Calling document.getElementById with an undefined argument.',
			'on static page',
			'Document.getElementById with a script-inserted element',
			'update `id` attribute via setAttribute/removeAttribute',
			'Ensure that the id attribute only affects elements present in a document',
			"in tree order, within the context object's tree",
			'Modern browsers optimize this method with using internal id cache. This test checks that their optimization should effect only append to `Document`, not append to `Node`.',
			"changing attribute's value via `Attr` gotten from `Element.attribute`.",
			'update `id` attribute via element.id',
			"where insertion order and tree order don't match",
			'Inserting an id by inserting its parent node',
			'Document.getElementById must not return nodes not present in document',
			'add id attribute via innerHTML',
			'remove id attribute via innerHTML',
			// The outerHTML cases require the outerHTML setter.
		],
		'html/dom/documents/dom-tree-accessors/Document.body.html': ["existing document's body"],
		'html/dom/documents/dom-tree-accessors/document.title-01.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-03.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-05.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-06.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-07.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-08.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-09.html': true,
		'html/dom/documents/dom-tree-accessors/document.title-not-in-html-svg.html': true,
		'html/semantics/document-metadata/the-title-element/title-multiple-elements.html': true,
		'html/semantics/document-metadata/the-title-element/title.text-01.html': true,
		'html/semantics/document-metadata/the-title-element/title.text-03.html': true,
		'html/dom/documents/dom-tree-accessors/document.forms.html': [
			'document.forms',
			'document.forms.item with string arg',
			'document.forms with empty string',
			'Document.forms should be a live collection',
			// Enumeration cases need HTMLCollection named own properties and enumerable members.
		],
		'html/dom/documents/dom-tree-accessors/nameditem-no-shadowing.tentative.html': [
			'document.forms is not shadowed',
		],
		'dom/nodes/Document-getElementsByTagName.html': [
			'Caching is allowed',
			"Shouldn't be able to set unsigned properties on a HTMLCollection (non-strict mode)",
			"Shouldn't be able to set unsigned properties on a HTMLCollection (strict mode)",
			'Should be able to set expando shadowing a proto prop (item)',
			'Should be able to set expando shadowing a proto prop (namedItem)',
			'HTML element with uppercase tagName never matches in HTML Documents',
			'Element in non-HTML namespace, no prefix, lowercase name',
			'Element in non-HTML namespace, no prefix, uppercase name',
			'Element in non-HTML namespace, prefix, lowercase name',
			'Element in non-HTML namespace, prefix, uppercase name',
			'Element in HTML namespace, no prefix, non-ascii characters in name',
			'Element in non-HTML namespace, non-ascii characters in name',
			'Element in HTML namespace, prefix, non-ascii characters in name',
			'Element in non-HTML namespace, prefix, non-ascii characters in name',
			'getElementsByTagName() should be a live collection',
			"getElementsByTagName('*')",
			// Preserve the existing selection; interface and named own-property coverage remains deferred.
		],
		'dom/nodes/NodeList-Iterable.html': true,
		'dom/nodes/Element-children.html': [
			'HTMLCollection edge cases',
			// The enumeration case requires named own properties.
		],
		'dom/nodes/Element-firstElementChild.html': true,
		'dom/nodes/Element-firstElementChild-namespace.html': true,
		'dom/nodes/Element-lastElementChild.html': true,
		'dom/nodes/Element-childElementCount.html': true,
		'dom/nodes/Element-childElementCount-nochild.html': true,
		'dom/nodes/Element-childElementCount-dynamic-add.html': true,
		'dom/nodes/Element-childElementCount-dynamic-remove.html': true,
		'dom/nodes/ParentNode-children.html': true,
		'dom/nodes/ParentNode-properties.html': true,
		'dom/nodes/ParentNode-querySelector-All-comma-selector.html': true,
		'dom/nodes/ParentNode-querySelector-All-multiple-not.html': true,
		'dom/nodes/ParentNode-querySelector-All-scope.html': [
			'querySelector',
			'querySelectorAll',
			'querySelector comma separated',
			'querySelectorAll comma separated',
			'querySelector with :scope > child should not match descendants',
			'querySelectorAll with :scope > child should only match direct children',
			// Remaining cases parse XML with DOMParser.
		],
		'dom/nodes/ParentNode-querySelector-argument-stringification.html': true,
		'dom/nodes/ParentNode-querySelector-attribute-change.html': true,
		'dom/nodes/ParentNode-querySelector-case-insensitive.html': true,
		'dom/nodes/ParentNode-querySelector-empty-attribute-value.html': true,
		'dom/nodes/ParentNode-querySelector-innerHTML.html': true,
		'dom/nodes/adoption.window.js': [
			/^(?!.* and ShadowRoot$)/,
			// The ShadowRoot cases need attachShadow.
		],
		'dom/nodes/Document-adoptNode.html': true,
		'dom/nodes/Document-adoptNode-DocumentFragment-with-host.window.js': [
			/^(?!adoptNode\(\) shadow root)/,
			// The shadow root case needs attachShadow.
		],
		'dom/nodes/Document-importNode.html': true,
		'dom/nodes/Element-tagName-adopt.html': true,
		'dom/nodes/Node-cloneNode.html': [
			/^(?!createElement\((a|area|audio|base|br|canvas|caption|col|colgroup|data|datalist|dialog|del|dir|dl|embed|fieldset|font|form|frame|frameset|h[1-6]|hr|iframe|img|ins|legend|li|link|map|meta|meter|object|ol|optgroup|option|output|param|pre|progress|q|script|select|source|style|table|tbody|td|textarea|th|time|tr|track|ul|video)\)$|implementation\.createDocument$)/,
			// The excluded createElement cases expect element interfaces that @clack/ui doesn't expose,
			// and the createDocument case reads charset, URL, and compatMode.
		],
		'dom/nodes/Node-cloneNode-document-with-doctype.html': true,
		'dom/nodes/Node-cloneNode-parser-created-names.html': true,
		'dom/nodes/Node-cloneNode-svg.html': true,
		'dom/nodes/Node-cloneNode-XMLDocument.html': true,
		'dom/nodes/Node-mutation-adoptNode.html': true,
		'dom/events/Event-dispatch-bubbles-false.html': true,
		'dom/events/Event-dispatch-bubbles-true.html': true,
		'dom/nodes/Document-createProcessingInstruction.html': [
			/^(?!Should throw an INVALID_CHARACTER_ERR )/,
			// ProcessingInstruction target validation remains unsupported.
		],
		'dom/nodes/ParentNode-append.html': [
			/\.append\(\)|ancestor of parent/,
			// The other pre-insertion validity checks remain unsupported.
		],
		'dom/nodes/append-on-Document.html': [
			'Document.append() without any argument, on a Document having no child.',
			'Document.append() with only one element as an argument, on a Document having no child.',
			// The others need pre-insertion validity checks.
		],
		'html/browsers/the-window-object/named-access-on-the-window-object/scoped-to-associated-document.html': true,
		'html/syntax/serializing-html-fragments/template.html': [
			'HTML fragment serialization algorithm should be applied to the template content',
			// The other case needs insertAdjacentHTML.
		],
		'dom/nodes/ParentNode-querySelector-invalid-comment-like.html': true,
		'dom/nodes/ParentNode-querySelector-is-nested-pseudo-class.html': true,
		'dom/nodes/ParentNode-querySelector-orphan-scope.html': true,
		'dom/nodes/ParentNode-querySelector-parent-context.html': true,
		'dom/nodes/ParentNode-querySelector-scope.html': true,
		'dom/nodes/ParentNode-querySelector-scope-in-not.html': true,
		'dom/nodes/ParentNode-querySelector-tag-case.html': true,
		'dom/nodes/ParentNode-querySelectorAll-case-insensitive-attribute-flag.html': true,
		'dom/nodes/ParentNode-querySelectorAll-nested-not-has.html': true,
		'dom/nodes/ParentNode-querySelectorAll-not-descendant.html': true,
		'dom/nodes/ParentNode-querySelectorAll-scope-colon-id-class.html': true,
		'dom/nodes/ParentNode-querySelectorAll-svg-class.html': true,
		'dom/nodes/ParentNode-querySelectors-exclusive.html': true,
		'dom/nodes/ParentNode-querySelectors-space-and-dash-attribute-value.html': true,
		'dom/nodes/Element-matches-complex-nth-last-of-type.html': true,
		'dom/nodes/Element-querySelectorAll-context-element.html': true,
		'dom/nodes/DocumentFragment-querySelectorAll-after-modification.html': true,
		'dom/nodes/querySelector-empty-id.html': true,
		'dom/nodes/querySelector-id-nth-child.html': true,
		'html/dom/reflection-misc.html': [/\.tabIndex:/, /^html\.inert:/],
		'html/dom/reflection-forms.html': [
			/\.tabIndex:/,
			/^(button|input|select|textarea|fieldset|optgroup|option)\.disabled:/,
		],
		'html/interaction/focus/sequential-focus-navigation-and-the-tabindex-attribute/focus-tabindex-default-value.html': true,
		'html/editing/focus/focus-management/active-element.html': true,
		'dom/nodes/insertion-removing-steps/blur-event.window.js': true,
		'html/editing/focus/focus-management/focus-blur.html': true,
		'html/editing/focus/focus-management/focusing-disconnected-noop.html': true,
		'html/editing/focus/focus-management/focusing-focused-noop.html': true,
		'html/interaction/focus/focus-file-input.html': true,
		'html/interaction/focus/focus-management/focus-events.html': true,
		'html/interaction/focus/focus-management/focus-event-targets-simple.html': true,
		'html/interaction/focus/tab-table-caption.html': true,
		// Other send_keys navigation tests require layout APIs.
		'focus/focus-sync-when-blur.html': [
			'Element.focus() in blur listener when focus has moved away',
		],
		'focus/focus-double-sync-calls.html': [
			'Element.focus() in focus listener when focus has moved away',
		],
		'inert/dynamic-inert-on-focused-element.html': true,
		'inert/inert-node-is-unfocusable.html': true,
		'inert/nested-inert-unfocusable.html': true,
		'inert/inert-canvas-fallback-content.html': [
			/^\s*(?:normal|inert) `/,
			// The three non-inert display:none cases require rendered visibility checks.
		],
		'inert/inert-label-focus.html': [
			'Calling focus() on an inert label should still send focus to its target.',
			'Calling focus() on a label for a control which is in an inert subtree should have no effect.',
			// The click case requires an input backend; its catch also swallows unsupported clicks.
		],
		'html/interaction/focus/tabindex-focus-flag.html': [
			'a should not be focusable by default.',
			'a[href] should be focusable by default.',
			'button should be focusable by default.',
			'input[type="hidden"] should not be focusable by default.',
			'input[type="button"] should be focusable by default.',
			'select should be focusable by default.',
			'textarea should be focusable by default.',
			'#summary-out should not be focusable by default.',
			'#summary-first should be focusable by default.',
			'#summary-second should not be focusable by default.',
			'[contenteditable] should be focusable by default.',
			'iframe should be focusable by default.',
			'img should not be focusable by default.',
			'A with tabindex=0 should be focusable.',
			'SUMMARY#summary-out-tabindex0 with tabindex=0 should be focusable.',
			'SUMMARY#summary-second-tabindex0 with tabindex=0 should be focusable.',
			'IMG with tabindex=0 should be focusable.',
			'A with tabindex=-1 should be focusable.',
			'SUMMARY#summary-out-tabindex-negative with tabindex=-1 should be focusable.',
			'SUMMARY#summary-second-tabindex-negative with tabindex=-1 should be focusable.',
			'IMG with tabindex=-1 should be focusable.',
			'A with tabindex=invalid should not be focusable.',
			'A#with-href with tabindex=invalid should be focusable.',
			'DIV with tabindex=invalid should not be focusable.',
			'SUMMARY#summary-out-tabindex-invalid with tabindex=invalid should not be focusable.',
			'IMG with tabindex=invalid should not be focusable.',
			// SVG focus coverage awaits its element interfaces.
		],
		'html/semantics/forms/the-input-element/number-disabled.html': true,
		'html/semantics/disabled-elements/disabledElement.html': true,
		'html/semantics/forms/the-label-element/labelable-elements.html': [
			'Check if the output element is a labelable element',
			'Check if the progress element is a labelable element',
			'Check if the select element is a labelable element',
			'Check if the textarea element is a labelable form-element',
			'Check if the button element is a labelable element',
			'Check if the hidden input element is not a labelable element.',
			'Check if the input element in radio state is a labelable element',
			'Check if the keygen element is not a labelable element',
			'Check if the meter element is a labelable element',
			'Check if the fieldset element is not a labelable element',
			'Check if the label element is not a labelable element',
			'Check if the object element is not a labelable element',
			'Check if the img element is not a labelable element',
			// The remaining cases cover the controls' labels collections.
		],
		'html/semantics/forms/the-label-element/forward-focus-to-associated-element.html': [
			'focusing a label with for attribute should forward focus to the associated element',
			'focusing a label without for attribute should fowrad focus to the first labelable child',
			'focusing a label with tabindex should not forward focus to the labelable element',
			'focusing a label with negative tabindex should not forward focus to the labelable element',
			'focusing a label with empty tabindex should forward focus to the labelable element',
			// The hidden-label case requires focusability to account for rendered visibility.
		],
		'dom/nodes/Document-createEvent.https.html': [
			/^(?:Event|Events|HTMLEvents|SVGEvents) should be an alias for Event\.$/i,
			/^createEvent\('(?:Event|Events|HTMLEvents|SVGEvents)'\) should be initialized correctly\.$/i,
			/^Should throw NOT_SUPPORTED_ERR for (?:unrecognized arguments|(?:pluralized )?(?:non-)?legacy event interface "[^"]+")$/,
			// Other aliases require specialized event factories.
		],
		'dom/nodes/Document-createTextNode.html': true,
		'dom/nodes/Document-createElement.html': [/^createElement\(.*\) in HTML document$/],
		'dom/nodes/Document-createElementNS.html': [
			/^createElementNS test in HTML document:/,
			/^(Lower|Upper)-case /,
			'null namespace',
			'undefined namespace',
			'empty string namespace',
		],
		'dom/nodes/Document-createComment.html': true,
		'dom/nodes/DOMImplementation-createDocument.html': [
			/^(?!createDocument test: (?:metadata|characterSet aliases) for )(?!.*,DocumentType node )/,
			// Created document metadata and doctype arguments remain unsupported.
		],
		'dom/nodes/DOMImplementation-createHTMLDocument.html': [
			/^createHTMLDocument test [0-7]:/,
			'Missing title argument',
			'createHTMLDocument(): document location getter is null',
			// The others read characterSet and URL, which @clack/ui documents don't track.
		],
		'dom/nodes/Document-createAttribute.html': [
			/^(?!XML document\.createAttribute\("(?:X|invalid\^Name|TITLE)"\)$)/,
			// XML cases that require createAttribute() to preserve name casing remain unsupported.
		],
		'dom/nodes/CharacterData-data.html': true,
		'dom/nodes/CharacterData-remove.html': true,
		'dom/nodes/Element-remove.html': true,
		'dom/nodes/Element-setAttribute.html': true,
		'dom/nodes/Element-setAttributeNodeNS.html': true,
		'dom/nodes/Element-removeAttribute.html': true,
		'dom/nodes/Element-removeAttributeNS.html': true,
		'dom/nodes/Element-setAttribute-crbug-1138487.html': true,
		'dom/nodes/Element-hasAttribute.html': true,
		'dom/nodes/attributes-namednodemap.html': true,
		'dom/nodes/attributes.html': [
			'Attribute loses its owner when removed',
			'Basic functionality of getAttributeNode/getAttributeNodeNS',
			'Basic functionality of setAttributeNode',
			'setAttributeNode should distinguish attributes with same local name and different namespaces',
			"setAttributeNode doesn't have case-insensitivity even with an HTMLElement 1",
			"setAttributeNode doesn't have case-insensitivity even with an HTMLElement 2",
			"setAttributeNode doesn't have case-insensitivity even with an HTMLElement 3",
			'Basic functionality of setAttributeNodeNS',
			'If attr’s element is neither null nor element, throw an InUseAttributeError.',
			'Replacing an attr by itself',
			'Basic functionality of removeAttributeNode',
			'setAttributeNode on bound attribute should throw InUseAttributeError',
			'setAttributeNode called with an Attr that has the same name as an existing one should not change attribute order',
			'Own property correctness with basic attributes',
			'Own property correctness with non-namespaced attribute before same-name namespaced one',
			'Own property correctness with namespaced attribute before same-name non-namespaced one',
			'Own property correctness with two namespaced attributes with the same name-with-prefix',
			'Own property names should only include all-lowercase qualified names for an HTML element in an HTML document',
			'Own property names should include all qualified names for a non-HTML element in an HTML document',
			'When qualifiedName does not match the Name production, an INVALID_CHARACTER_ERR exception is to be thrown. (toggleAttribute)',
			'toggleAttribute should lowercase its name argument (upper case attribute)',
			'toggleAttribute should lowercase its name argument (mixed case attribute)',
			"toggleAttribute should not throw even when qualifiedName starts with 'xmlns'",
			'Basic functionality should be intact. (toggleAttribute)',
			'toggleAttribute should not change the order of previously set attributes.',
			'toggleAttribute should set the first attribute with the given name',
			'toggleAttribute should set the attribute with the given qualified name',
			'When qualifiedName does not match the Name production, an INVALID_CHARACTER_ERR exception is to be thrown. (setAttribute)',
			'setAttribute should lowercase its name argument (upper case attribute)',
			'setAttribute should lowercase its name argument (mixed case attribute)',
			"setAttribute should not throw even when qualifiedName starts with 'xmlns'",
			'Basic functionality should be intact.',
			'setAttribute should not change the order of previously set attributes.',
			'setAttribute should set the first attribute with the given name',
			'setAttribute should set the attribute with the given qualified name',
			'When qualifiedName does not match the Name production, an INVALID_CHARACTER_ERR exception is to be thrown. (setAttributeNS)',
			'When qualifiedName does not match the QName production, an INVALID_CHARACTER_ERR exception is to be thrown.',
			'null and the empty string should result in a null namespace.',
			'A namespace is required to use a prefix.',
			'The xml prefix should not be allowed for arbitrary namespaces',
			"XML-namespaced attributes don't need an xml prefix",
			'The xmlns prefix should not be allowed for arbitrary namespaces',
			'The xmlns qualified name should not be allowed for arbitrary namespaces',
			'xmlns should be allowed as local name',
			'The XMLNS namespace should require xmlns as prefix or qualified name',
			'xmlns should be allowed as prefix in the XMLNS namespace',
			'xmlns should be allowed as qualified name in the XMLNS namespace',
			'Setting the same attribute with another prefix should not change the prefix',
			'setAttribute should not throw even if a load is not allowed',
			'Attribute values should not be parsed.',
			'Unset attributes return null',
			'First set attribute is returned by getAttribute',
			'Style attributes are not normalized',
			'Only lowercase attributes are returned on HTML elements (upper case attribute)',
			'Only lowercase attributes are returned on HTML elements (mixed case attribute)',
			'First set attribute is returned with mapped attribute set later',
			'Non-HTML element with upper-case attribute',
			'Attribute with prefix in local name',
			'getAttributeNames tests',
			'Attributes should work in document fragments.',
			'Specified attributes should be accessible.',
			'Entities in attributes should have been expanded while parsing.',
			'First set attribute is returned with mapped attribute set first',
			'setAttributeNode, if it fires mutation events, should fire one with the new node when resetting an existing attribute',
			'setAttributeNode, if it fires mutation events, should fire one with the new node when resetting an existing attribute (outer shell)',
		],
		'dom/nodes/Document-createCDATASection.html': true,
		'dom/nodes/Node-compareDocumentPosition.html': true,
		'dom/nodes/Node-contains.html': true,
		'dom/nodes/Node-isConnected.html': ['Test with ordinary child nodes'],
		'dom/nodes/rootNode.html': [
			'getRootNode() must return the context object when it does not have any parent',
			'getRootNode() must return the parent node of the context object when the context object has a single ancestor not in a document',
			'getRootNode() must return the document when a node is in document',
			'getRootNode() must return a document fragment when a node is in the fragment',
			// The remaining case requires shadow DOM and composed traversal.
		],
		'dom/nodes/Node-nodeName.html': true,
		'dom/nodes/Node-nodeValue.html': true,
		'dom/nodes/Node-textContent.html': true,
		'dom/nodes/Node-parentNode.html': ['Document', 'Doctype', 'Root element', 'Element'],
		'dom/nodes/Node-parentElement.html': true,
		'dom/nodes/Node-insertBefore.html': [
			'Calling insertBefore with a reference child whose parent is not the context node must throw a NotFoundError.',
			'Inserting a node before itself should not move the node',
			"Should check that 'node' is not an ancestor of 'parent' before checking whether 'child' is a child of 'parent'",
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' is of a type that can have a parent.",
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' is of a type that can have a parent of the type that 'parent' is.",
			"Should check whether 'child' is a child of 'parent' before checking whether 'node' can be inserted into the document given the kids the document has right now.",
			'If node is a host-including inclusive ancestor of parent, then throw a HierarchyRequestError DOMException.',
			'Calling insertBefore with an inclusive ancestor of the context object must throw HIERARCHY_REQUEST_ERR.',
		],
		'html/browsers/the-window-object/named-access-on-the-window-object/basics.html': [
			'A named property must return an element as-is if its name attribute matches',
			'A named property must not be set if the element is not reachable from the Document',
			'A named property must not be enumerable',
			'A named property must return any element for which the id attribute matches',
			'A non element node in the document should not cause errors',
			// Multiple matches require live HTMLCollection support.
		],
		'html/browsers/the-window-object/named-access-on-the-window-object/changing.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/removing.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/existing-prop.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/name-attribute-elements.html':
			[
				'Only elements with specific local names may be returned if their name attribute matches (negative test)',
				'Removing an element for which the name attribute is not tracked, must not cause errors upon removing it',
				// The positive case requires a live HTMLCollection.
			],
		'html/browsers/the-window-object/named-access-on-the-window-object/id-non-html-elements.html': [
			'Parsed svg and math elements with an id are exposed',
			// Other cases require append() or live HTMLCollection support.
		],
		'css/css-color/parsing/color-invalid-color-function.html': true,
		'css/css-color/parsing/color-invalid-color-layers-function.html': true,
		'css/css-color/parsing/color-invalid-color-mix-function.html': true,
		'css/css-color/parsing/color-invalid-named-color.html': [
			/^(?!.*\u212A)/,
			// Named colors containing U+212A KELVIN SIGN still fold to ASCII k.
		],
		'css/css-color/parsing/color-invalid-relative-color.html': true,
		'css/css-color/parsing/color-invalid-rgb.html': [
			'e.style[\'color\'] = "rgb(0, 0, 0deg)" should not set the property value',
			'e.style[\'color\'] = "rgb(0, 0, light)" should not set the property value',
			'e.style[\'color\'] = "rgb()" should not set the property value',
			'e.style[\'color\'] = "rgb(0)" should not set the property value',
			'e.style[\'color\'] = "rgb(0, 0)" should not set the property value',
			'e.style[\'color\'] = "rgb(0%)" should not set the property value',
			'e.style[\'color\'] = "rgb(0%, 0%)" should not set the property value',
			'e.style[\'color\'] = "rgba(0, 0, 0, 0deg)" should not set the property value',
			'e.style[\'color\'] = "rgba(0, 0, 0, light)" should not set the property value',
			'e.style[\'color\'] = "rgba()" should not set the property value',
			'e.style[\'color\'] = "rgba(0)" should not set the property value',
			'e.style[\'color\'] = "rgba(0, 0, 0, 0, 0)" should not set the property value',
			'e.style[\'color\'] = "rgba(0%)" should not set the property value',
			'e.style[\'color\'] = "rgba(0%, 0%)" should not set the property value',
			'e.style[\'color\'] = "rgba(0%, 0%, 0%, 0%, 0%)" should not set the property value',
			// none, mixed number and percentage, and comma syntax errors are still accepted.
		],
		'css/css-color/parsing/color-invalid.html': [
			/^(?!(?:e\.style\['color'\] = "rgb\(10%, 20, 30%\)" should not set the property value|e\.style\['color'\] = "rgba\(-2, 300, 400%, -0\.5\)" should not set the property value)$)/,
			// Mixed number and percentage rgb() arguments are still accepted.
		],
		'css/cssom/css-style-attribute-modifications.html': true,
		'css/cssom/setproperty-null-undefined.html': true,
		'css/selectors/child-indexed-during-parse.html': true,
		'css/selectors/first-child.html': true,
		'css/selectors/first-of-type.html': true,
		'css/selectors/has-argument-with-explicit-scope.html': [
			/^(?!(?::has\(:scope \.c\) matches expected elements on scope1|\.a:has\(:scope\) \.c matches expected elements on scope1|\.a:has\(:scope\) \.c and :is\(\.a :scope \.c\) returns same elements on scope1)$)/,
			// :scope inside :has() arguments remains unsupported.
		],
		'css/selectors/has-basic.html': [
			/^(?!(?:closest\(\.ancestor:has\(\.descendant\)\) returns expected element)$)/,
			// closest() with :has() still fails.
		],
		'css/selectors/has-matches-to-uninserted-elements.html': true,
		'css/selectors/has-relative-argument.html': [
			/^(?!(?:\.x:has\(\.d \.e\) matches expected elements|\.y:has\(\.g \.h\) matches expected elements)$)/,
			// Two descendant-combinator :has() arguments still fail.
		],
		// @bomb.sh/css 0.2.0 doesn't ship :lang(), so lang-pseudo-class-disconnected.html and
		// selectors-4/lang-singleton-subtag-matching.html are left out until it does.
		'css/selectors/is-where-basic.html': [
			/^(?!(?::is\(\) matches expected elements)$)/,
			// The :is() matching case still fails.
		],
		'css/selectors/is-where-not.html': [
			/^(?!(?::not\(:is\(\*\|div\)\) matches expected elements|:not\(:is\(svg\|div\)\) matches expected elements)$)/,
			// Namespace-qualified selectors remain unsupported.
		],
		'css/selectors/last-child.html': true,
		'css/selectors/last-of-type.html': true,
		'css/selectors/not-complex.html': true,
		'css/selectors/only-child.html': true,
		'css/selectors/only-of-type.html': true,
		'css/selectors/pseudo-enabled-disabled.html': true,
		'css/selectors/query/query-is.html': true,
		'css/selectors/query/query-where.html': true,
		'css/selectors/selector-after-font-family.html': true,
		'dom/collections/HTMLCollection-as-prototype.html': true,
		'dom/collections/HTMLCollection-delete.html': [
			/^(?!(?:Strict name)$)/,
			// Strict-mode deletion of a named property still fails.
		],
		'dom/collections/HTMLCollection-own-props.html': [
			/^(?!(?:Setting non-array index while named property exists \(loose\)|Setting non-array index while named property exists \(strict\))$)/,
			// Setting a non-index property over a named property still fails.
		],
		'dom/collections/namednodemap-supported-property-names.html': true,
		'dom/events/Event-dispatch-bubble-canceled.html': true,
		'dom/events/Event-dispatch-multiple-cancelBubble.html': true,
		'dom/events/Event-dispatch-multiple-stopPropagation.html': true,
		'dom/events/Event-dispatch-omitted-capture.html': true,
		'dom/events/Event-dispatch-order.html': true,
		'dom/events/Event-dispatch-propagation-stopped.html': true,
		'dom/events/Event-dispatch-reenter.html': true,
		'dom/events/Event-dispatch-target-moved.html': true,
		'dom/events/Event-dispatch-target-removed.html': true,
		'dom/events/EventTarget-window-constructor.html': true,
		'dom/nodes/Attr-prefix.html': true,
		'dom/nodes/DOMImplementation-createDocumentType.html': true,
		'dom/nodes/Document-createEvent-touchevent.window.js': true,
		'dom/nodes/Document-doctype.html': true,
		'dom/nodes/Document-implementation.html': [
			'Getting implementation off different documents',
			// DOMImplementation is not cached per document.
		],
		'dom/nodes/DocumentFragment-constructor.html': [
			'Create a valid document DocumentFragment',
			// The constructor does not use the global object's associated document.
		],
		'dom/nodes/DocumentType-literal.html': true,
		'dom/nodes/DocumentType-remove.html': true,
		'dom/nodes/Element-childElement-null.html': true,
		'dom/nodes/Element-matches-active-pseudo-class.html': true,
		'dom/nodes/Element-tagName.html': [
			/^(?!tagName should be updated when changing ownerDocument$)/,
			// That case parses XML with DOMParser.
		],
		'dom/nodes/Node-childNodes-cache.html': true,
		'dom/nodes/Node-properties.html': [
			/^(?!.*\.(?:previousElementSibling|nextElementSibling|className|compatMode|characterSet|inputEncoding|charset|wholeText)$)(?!(?:foreignDoc|xmlDoc)\.(?:URL|documentURI)$)(?!(?:detachedXml|xml)Element\.namespaceURI$)(?!xmlDoctype\.ownerDocument$)/,
			// Element sibling traversal, className, wholeText, document metadata, and XML document element
			// namespaces remain unsupported.
		],
		'dom/nodes/Node-removeChild.html': [
			/^(?!.* from a frame document )(?!Passing a value that is not a Node )/,
			// Frame documents and the non-Node TypeError case remain unsupported.
		],
		'dom/nodes/NodeList-live-mutations.window.js': [
			'NodeList live mutations: NodeList.length',
			'NodeList live mutations: NodeList[index]',
			// item() and own property names do not track live mutations.
		],
		'dom/nodes/ParentNode-querySelector-basic-has.html': true,
		'dom/nodes/ParentNode-querySelector-class-change.html': true,
		'dom/nodes/ParentNode-querySelector-hyphen-prefix.html': [
			'ID selector with hyphen-prefix followed by letters',
			'Class selector with hyphen-prefix followed by letters',
			// Hyphen-prefixed identifiers followed by digits remain unsupported.
		],
		'dom/nodes/ParentNode-querySelector-is-not.html': true,
		'dom/nodes/ParentNode-querySelector-last-child-combinator.html': true,
		'dom/nodes/ParentNode-querySelector-nested-nth-child.html': true,
		'dom/nodes/ParentNode-querySelector-nested.html': true,
		'dom/nodes/ParentNode-querySelector-nth-of-type-complex.html': true,
		'dom/nodes/ParentNode-querySelector-svg-not-root.html': true,
		'dom/nodes/ParentNode-querySelectorAll-removed-elements.html': true,
		'dom/nodes/ParentNode-querySelectorAll-svg-append.html': true,
		'dom/nodes/case.html': [
			/^(?!getElementsByTagNameNS )/,
			// getElementsByTagNameNS remains unsupported.
		],
		'dom/nodes/insertion-removing-steps/later-script-removed-by-earlier-script.html': true,
		'dom/nodes/insertion-removing-steps/script-does-not-run-on-child-removal.window.js': true,
		'dom/nodes/name-validation.html': true,
		'html/browsers/the-window-object/accessing-other-browsing-contexts/iterator.html': true,
		'html/browsers/the-window-object/defaultstatus.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/doc-no-window.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/strict-mode-redefine-readonly-property.html': true,
		'html/browsers/the-window-object/named-access-on-the-window-object/window-null-names.html': true,
		'html/dom/documents/dom-tree-accessors/document.head-01.html': true,
		'html/dom/documents/dom-tree-accessors/document.head-02.html': true,
		'html/dom/documents/dom-tree-accessors/nameditem-03.html': true,
		'html/editing/focus/focus-management/focus-on-all-elements.html': true,
		'html/interaction/focus/processing-model/legend.html': true,
		'html/interaction/focus/the-autofocus-attribute/not-on-first-task.html': true,
		'html/semantics/forms/the-input-element/checkable-active-space-key-being-disabled.html': true,
		'html/semantics/forms/the-input-element/checkable-active-space-key-prevented-default.html': true,
		'html/semantics/forms/the-input-element/checkable-active-space-key-untrusted-event.html': true,
		'html/semantics/forms/the-input-element/radio-groupname-case.html': true,
		'html/semantics/forms/the-input-element/required_attribute.html': true,
		'html/semantics/forms/the-input-element/time-datalist-crash.html': true,
		'html/semantics/forms/the-input-element/type-change-file-to-text-crash.html': true,
		'html/syntax/parsing/Document.getElementsByTagName-foreign-02.html': true,
		'html/syntax/parsing/Object-prototype-names.html': true,
		'html/syntax/parsing/foreign_content_dom_properties.html': true,
		'html/syntax/parsing/html-integration-point.html': true,
		'html/syntax/parsing/math-parse01.html': true,
		'html/syntax/parsing/math-parse03.html': true,
		'uievents/legacy-domevents-tests/approved/stopImmediatePropagation.effect.html': true,
		'uievents/legacy-domevents-tests/approved/stopPropagation.deferred.effect.html': true,
		'uievents/legacy-domevents-tests/submissions/Microsoft/converted/EventListener.dispatch.new.event.html': true,
		'webidl/ecmascript-binding/attributes-accessors-unique-function-objects.html': true,
	},
	exclude: { '**': true },
	// excluded cases that run for their shared state, but we don't wait for
	forceTimeout: {
		// PageTransitionEvent and pageshow remain unsupported.
		'html/syntax/parsing/the-end.html': ['pageshow', 'order'],
		// Waits on an iframe load the fixture cannot deliver.
		'dom/nodes/Node-parentNode.html': ['Removed iframe'],
		// Waits for a javascript: link to run, which needs navigation.
		'dom/events/Event-dispatch-click.html': ['pick the first with activation behavior <a href>'],
		// Waits for the toggle of a details parsed with open, which never fires.
		'html/semantics/interactive-elements/the-details-element/toggleEvent.html': [
			"Setting open=true on an opened 'details' element should not fire a toggle event at the 'details' element",
		],
		// CSS transitions and animations never run, and real clicks need test_driver input.
		'dom/events/Event-dispatch-on-disabled-elements.html': [
			'CSS Animation animationstart, animationiteration, animationend fire on disabled form elements',
			'CSS Transitions transitionrun, transitionstart, transitionend events fire on disabled form elements',
			'CSS Transitions transitioncancel event fires on disabled form elements',
			"CSS Animation's animationcancel event fires on disabled form elements",
			'Real clicks on disabled elements must not dispatch events.',
		],
	},
};

export default config;
