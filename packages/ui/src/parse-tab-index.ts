// https://html.spec.whatwg.org/multipage/interaction.html#dom-tabindex
export function parseTabIndex(attribute: string | null): number | null {
	const match = attribute?.match(/^[\t\n\f\r ]*([+-]?[0-9]+)/);
	const value = match ? Number(match[1]) : NaN;
	return value >= -2147483648 && value <= 2147483647 ? value || 0 : null;
}
