import { Disablable, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLOptGroupElement extends mixin(HTMLElement, [Disablable]) {}
