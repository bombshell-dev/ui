/* oxlint-disable bombshell-dev/exported-function-async -- DOM apis are synchronous. */

/**
 * The window's custom element registry. Nothing can be defined in it yet, since elements are never
 * upgraded, so lookups find nothing. Frameworks read it to tell custom elements from built-ins.
 * https://html.spec.whatwg.org/multipage/custom-elements.html#customelementregistry
 */
export class CustomElementRegistry {
	define(name: string): never {
		throw new DOMException(
			`Custom elements are not supported yet, so ${name} can't be defined`,
			'NotSupportedError',
		);
	}

	get(_name: string): undefined {
		return undefined;
	}

	getName(_constructor: unknown): null {
		return null;
	}

	/** Never settles, since nothing is ever defined. */
	whenDefined(_name: string): Promise<never> {
		return new Promise(() => {});
	}

	upgrade(_root: unknown): void {}
}
