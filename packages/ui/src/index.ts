import { createNodePlatform } from './platform/node.ts';
import { startUI, type UI, type UIOptions } from './ui.ts';

export type { UI, UIOptions } from './ui.ts';

/** Create a UI on this process's terminal. */
export async function createUI(options: UIOptions = {}): Promise<UI> {
	return startUI(createNodePlatform(options), options);
}

export { fps, asap, type FrameClock } from './frame-clock.ts';
export { DOMParser } from './dom-parser.ts';
export {
	type NativeEventDispatch,
	type NativeEvent,
	type NativeKeyboardEvent,
	type NativeEventModifiers,
} from './dispatch.ts';
export {
	Document,
	Element,
	ParentNode,
	InputEvent,
	type InputEventInit,
	KeyboardEvent,
	type KeyboardEventInit,
	Text,
	createHTMLDocument,
	HTMLDocument,
	HTMLElement,
	HTMLHtmlElement,
	HTMLHeadElement,
	HTMLBodyElement,
	HTMLButtonElement,
	HTMLAnchorElement,
	HTMLInputElement,
	HTMLSelectElement,
	HTMLTextAreaElement,
	HTMLFieldSetElement,
	HTMLOptionElement,
	HTMLOptGroupElement,
	HTMLIFrameElement,
	HTMLDetailsElement,
	HTMLSummaryElement,
	HTMLTemplateElement,
	HTMLLabelElement,
	HTMLSpanElement,
	HTMLParagraphElement,
	HTMLTitleElement,
	HTMLUnknownElement,
} from './dom.ts';

export type {
	ColorValue,
	BorderWidthValue,
	FlexDirectionValue,
	DisplayValue,
	LengthValue,
	BorderStyleValue,
} from './style.ts';
