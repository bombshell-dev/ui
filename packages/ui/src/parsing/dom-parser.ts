/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for missing arguments and bad enum values. */

import type { Document } from '../dom.ts';
import { parseDocument } from './parse.ts';

/** The XML types `DOMParser` accepts. @clack/ui has no XML parser, so they throw `NotSupportedError`. */
const XML_TYPES = new Set([
	'text/xml',
	'application/xml',
	'application/xhtml+xml',
	'image/svg+xml',
]);

/**
 * Parses markup into a new document that nothing renders.
 * https://developer.mozilla.org/en-US/docs/Web/API/DOMParser
 */
export class DOMParser {
	parseFromString(string: string, type: string): Document {
		if (arguments.length < 2) {
			throw new TypeError('parseFromString requires a string and a type');
		}
		const mimeType = `${type}`;
		if (mimeType === 'text/html') {
			return parseDocument(`${string}`);
		}
		if (XML_TYPES.has(mimeType)) {
			throw new DOMException('XML parsing is not supported', 'NotSupportedError');
		}
		throw new TypeError(`${mimeType} is not a type DOMParser supports`);
	}
}
