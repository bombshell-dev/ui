import { Disablable, FormControl, HTMLElement } from '../dom.ts';
import { mixin } from '../dom/mixins/mixin.ts';

export class HTMLFieldSetElement extends mixin(HTMLElement, [Disablable, FormControl]) {}
