/** A CSS module script, which `@clack/ui/loader` loads as a constructed style sheet. */
declare module '*.css' {
	const sheet: import('@clack/ui').CSSStyleSheet;
	export default sheet;
}
