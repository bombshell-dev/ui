export const HTML_NS = 'http://www.w3.org/1999/xhtml';
export const SVG_NS = 'http://www.w3.org/2000/svg';
export const XML_NS = 'http://www.w3.org/XML/1998/namespace';
export const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';

/** Converts a namespace argument, where null and the empty string both mean no namespace. */
export function toNamespace(namespace: string | null): string | null {
	return namespace == null ? null : `${namespace}` || null;
}
