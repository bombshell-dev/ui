/* oxlint-disable bombshell-dev/exported-function-async -- Fixture location setup is synchronous. */

class UnsupportedNavigationError extends Error {}

/** Expose the current fixture URL without pretending to navigate between documents. */
export function createLocation(url: URL): object {
	const navigate = (): never => {
		throw new UnsupportedNavigationError('WPT document navigation is not supported');
	};
	const location = {
		assign: navigate,
		replace: navigate,
		reload: navigate,
		toString: () => url.href,
		[Symbol.toStringTag]: 'Location',
	};
	for (const name of [
		'href',
		'origin',
		'protocol',
		'host',
		'hostname',
		'port',
		'pathname',
		'search',
		'hash',
	] as const) {
		Object.defineProperty(location, name, {
			get: () => url[name],
			set: navigate,
			enumerable: true,
		});
	}
	return location;
}
