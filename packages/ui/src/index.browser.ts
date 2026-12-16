import type { FrameClock } from './frame-clock.ts';
import { createXtermPlatform, type XtermTerminal } from './platform/xterm.ts';
import { startUI, type UI } from './ui.ts';

export type { UI } from './ui.ts';

export interface UIOptions {
	/** The xterm.js terminal to render into. Browsers have no default terminal. */
	output: XtermTerminal;
	signal?: AbortSignal;
	clock?: FrameClock;
}

/** Create a UI on an xterm.js terminal. */
export async function createUI(options: UIOptions): Promise<UI> {
	return startUI(createXtermPlatform(options.output), options);
}

export { fps, asap, type FrameClock } from './frame-clock.ts';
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
	HTMLLabelElement,
	HTMLSpanElement,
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
