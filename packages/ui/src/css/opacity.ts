/* oxlint-disable bombshell-dev/max-params -- Fading takes the document, the color or op, and the fade explicitly. */
import { close, open, text, type Op } from '@bomb.sh/tty';
import { convert, parse } from 'hueful';
import type { Document } from '../dom.ts';
import { TEXT_DIM } from './controls.ts';
import { systemColorOf } from './style-document.ts';

/**
 * How an element and everything in it draws under `opacity`. A terminal can't paint a group offscreen and blend
 * it as one, so each color in the group is drawn with its alpha scaled by the group's opacity instead, and tty
 * blends it over what is beneath. That matches CSS wherever the group's boxes don't overlap each other; where a
 * translucent box sits on another in the same group, the one below shows through it.
 */
export interface Fade {
	/** The product of the element's `opacity` and its ancestors'. */
	readonly opacity: number;
	/**
	 * Whether the group's text color is one tty can't scale, a system color the terminal never reported, so text
	 * that inherits it draws faint instead.
	 */
	readonly faint: boolean;
}

export const OPAQUE: Fade = Object.freeze({ opacity: 1, faint: false });

type Color = NonNullable<Parameters<typeof open>[1]>['bg'] & {};

const OPEN = open('').directive;
const TEXT = text('').directive;
const CLOSE = close().directive;

/**
 * `color` with its alpha scaled by `opacity`, as tty reads colors, or undefined where it can't be: a system color
 * whose value the terminal never reported. `currentcolor` is left as it is, since tty resolves it to the
 * element's own color, which is scaled already. Nothing at all draws at an opacity of 0.
 */
export function fadeColor(document: Document, color: Color, opacity: number): Color | undefined {
	if (opacity >= 1) {
		return color;
	}
	if (typeof color === 'number') {
		const alpha = color >>> 24;
		// An alpha of 0 is transparent, or a symbolic color tty resolves itself.
		return alpha === 0 ? (opacity <= 0 ? 0 : undefined) : rgbaText(color, (alpha / 255) * opacity);
	}
	const lower = color.toLowerCase();
	if (lower === 'currentcolor' || lower === 'transparent') {
		return color;
	}
	if (opacity <= 0) {
		return 'transparent';
	}
	const system = systemColorOf(document, lower);
	if (system !== undefined) {
		return rgbaText(system, opacity);
	}
	const parsed = parse(color);
	if (parsed === null || parsed.space === 'cmyk') {
		return undefined;
	}
	const [r, g, b, alpha = 1] = convert(parsed.space, 'rgb', parsed.value);
	return `rgba(${channel(r)}, ${channel(g)}, ${channel(b)}, ${round(alpha * opacity)})`;
}

/**
 * The fade of a box whose own `opacity` is `own`, inside a group faded by `parent`, whose text color is
 * `textColor`: the raw color it draws its text in, its own or inherited.
 */
export function nestedFade(document: Document, parent: Fade, own: number, textColor: string): Fade {
	const opacity = parent.opacity * own;
	if (opacity >= 1) {
		return OPAQUE;
	}
	return { opacity, faint: fadeColor(document, textColor, opacity) === undefined };
}

/**
 * `op` drawn under `fade`. An element in a faded group takes its text color explicitly, as `textColor` scaled,
 * since the color it would inherit from tty is either unscaled or scaled for another group. Text with no color
 * of its own inherits its box's, which is already scaled, and draws faint where that color couldn't be. A color
 * that can't be scaled stays as it is.
 */
export function fadeOp(document: Document, op: Op, fade: Fade, textColor?: string): Op {
	if (fade.opacity >= 1 || op.directive === CLOSE) {
		return op;
	}
	const scale = (color: Color | undefined): Color | undefined =>
		color === undefined ? undefined : (fadeColor(document, color, fade.opacity) ?? color);
	if (op.directive === OPEN) {
		const color = op.color ?? textColor;
		return {
			...op,
			...(color === undefined ? {} : { color: scale(color) }),
			...(op.bg === undefined ? {} : { bg: scale(op.bg) }),
			...(op.border?.color === undefined
				? {}
				: { border: { ...op.border, color: scale(op.border.color) } }),
		};
	}
	if (op.directive === TEXT) {
		const color = op.color ?? textColor;
		const faint =
			color === undefined ? fade.faint : fadeColor(document, color, fade.opacity) === undefined;
		const attrs = (op.attrs ?? 0) | (faint ? TEXT_DIM : 0);
		return {
			...op,
			...(color === undefined ? {} : { color: scale(color) }),
			...(op.bg === undefined ? {} : { bg: scale(op.bg) }),
			...(op.underlineColor === undefined ? {} : { underlineColor: scale(op.underlineColor) }),
			...(attrs === 0 ? {} : { attrs }),
		};
	}
	return op;
}

function rgbaText(rgb: number, alpha: number): string {
	return `rgba(${(rgb >> 16) & 0xff}, ${(rgb >> 8) & 0xff}, ${rgb & 0xff}, ${round(alpha)})`;
}

function channel(value: number): number {
	return Math.round(Math.min(Math.max(value, 0), 255));
}

function round(alpha: number): number {
	return Math.round(Math.min(Math.max(alpha, 0), 1) * 1000) / 1000;
}
