import { Disablable, Focusable, FormControl, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLTextAreaElement extends mixin(HTMLElement, [Disablable, Focusable, FormControl]) {}
