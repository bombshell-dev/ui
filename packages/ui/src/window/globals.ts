/* oxlint-disable bombshell-dev/exported-function-async -- installing globals is synchronous. */

import { interfaces } from './interfaces.ts';
import { Window } from './window.ts';

// Interface objects are writable, configurable, non-enumerable properties of a window (WebIDL).
for (const [name, value] of Object.entries(interfaces)) {
	Object.defineProperty(Window.prototype, name, { value, writable: true, configurable: true });
}

/**
 * Point `target`'s browser globals at `window` until disposed: `window`, `document`,
 * `requestAnimationFrame`, `cancelAnimationFrame`, `getSelection`, `matchMedia`, `customElements`, and the DOM
 * interface objects. Shims on one target can be disposed in any order: the newest one still applied
 * wins, and disposing the last restores whatever `target` held before. Modules that captured a
 * global keep it.
 */
export function applyShims(window: Window, target: object): Disposable {
	const scope = target as Record<string, unknown>;
	let shims = active.get(scope);
	if (!shims) {
		const original = new Map<string, PropertyDescriptor | undefined>();
		for (const name of names) {
			original.set(name, Object.getOwnPropertyDescriptor(scope, name));
		}
		shims = { original, windows: [] };
		active.set(scope, shims);
	}
	const entry = { window };
	shims.windows.push(entry);
	install(scope, window);

	return {
		[Symbol.dispose]() {
			const { original, windows } = shims;
			const index = windows.indexOf(entry);
			if (index === -1) {
				return;
			}
			windows.splice(index, 1);
			const top = windows.at(-1);
			if (top) {
				// Another shim is still applied: its window takes over, whatever order shims are disposed in.
				install(scope, top.window);
				return;
			}
			for (const [name, descriptor] of original) {
				if (descriptor) {
					Object.defineProperty(scope, name, descriptor);
				} else {
					delete scope[name];
				}
			}
			active.delete(scope);
		},
	};
}

/** The window methods `applyShims` defines, bound to the window. */
const methods = [
	'requestAnimationFrame',
	'cancelAnimationFrame',
	'getSelection',
	'matchMedia',
] as const;

/** The globals `applyShims` defines. */
const names = ['window', 'document', ...methods, 'customElements', ...Object.keys(interfaces)];

/**
 * The shims applied to each target, oldest first, with the globals the target held before the
 * first one. The newest shim's window is the one installed.
 */
const active = new WeakMap<
	object,
	{ original: Map<string, PropertyDescriptor | undefined>; windows: { window: Window }[] }
>();

function install(scope: Record<string, unknown>, window: Window): void {
	function define(name: string, descriptor: PropertyDescriptor): void {
		Object.defineProperty(scope, name, { configurable: true, ...descriptor });
	}
	define('window', { value: window, writable: true });
	define('document', { get: () => window.document });
	for (const name of methods) {
		define(name, { value: window[name].bind(window), writable: true });
	}
	define('customElements', { value: window.customElements, writable: true });
	for (const [name, value] of Object.entries(interfaces)) {
		define(name, { value, writable: true });
	}
}
