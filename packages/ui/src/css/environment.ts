/**
 * What media queries read from outside the document, kept per window: for now the terminal's color
 * scheme, which `prefers-color-scheme` and `light-dark()` follow.
 */

export type ColorScheme = 'light' | 'dark';

interface View {
	readonly document: object;
}

type Observer = (view: View, scheme: ColorScheme) => void;

const schemes = new WeakMap<View, ColorScheme>();
const observers: Observer[] = [];

/**
 * The color scheme `view`'s user prefers. Until the terminal says, `light`, as a browser reports
 * when there is no preference.
 */
export function preferredColorScheme(view: View | null): ColorScheme {
	return (view && schemes.get(view)) ?? 'light';
}

/** Records the scheme the terminal reported for `view` and, if it changed, tells every observer. */
export function setPreferredColorScheme(view: View, scheme: ColorScheme): boolean {
	if (preferredColorScheme(view) === scheme) {
		return false;
	}
	schemes.set(view, scheme);
	for (const observer of observers) {
		observer(view, scheme);
	}
	return true;
}

/** Runs `observer` after every change to a window's preferred color scheme. */
export function observeColorScheme(observer: Observer): void {
	observers.push(observer);
}
