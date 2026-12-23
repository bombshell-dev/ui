// The native case maps agree with the ASCII ones on ASCII-only strings and are much faster.
const NON_ASCII = /[^\0-\x7f]/;

export function asciiLowercase(s: string): string {
	return NON_ASCII.test(s) ? s.replace(/[A-Z]/g, (c) => c.toLowerCase()) : s.toLowerCase();
}

export function asciiUppercase(s: string): string {
	return NON_ASCII.test(s) ? s.replace(/[a-z]/g, (c) => c.toUpperCase()) : s.toUpperCase();
}

/** https://infra.spec.whatwg.org/#strip-and-collapse-ascii-whitespace */
export function stripAndCollapseAsciiWhitespace(value: string): string {
	return value.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
}
