import { Element } from '../dom.ts';

/** An element in the SVG namespace. A terminal can't paint SVG, so layout skips it and its text. */
export class SVGElement extends Element {}
