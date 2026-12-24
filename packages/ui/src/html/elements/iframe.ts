import { Focusable, HTMLElement } from '../../dom.ts';
import { mixin } from '../../dom/mixins/mixin.ts';

export class HTMLIFrameElement extends mixin(HTMLElement, [Focusable]) {}
