import { Focusable, HTMLElement } from '../../dom.ts';
import { mixin } from '../../dom/mixins/mixin.ts';

export class HTMLAnchorElement extends mixin(HTMLElement, [Focusable]) {}
