/** A CSS module script, which `@clack/ui/loader` loads as a constructed style sheet. */
declare module '*.css' {
	import type { CSSStyleSheet } from '@clack/ui';

	const sheet: CSSStyleSheet;
	export default sheet;
}
