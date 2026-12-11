/* oxlint-disable bombshell-dev/exported-function-async -- Mixin factories return classes synchronously. */

/** Define a class mixin that supports instanceof and type narrowing. */
export function createMixin<Members, Base extends Constructor = Constructor>(
	define: (Base: Base) => Constructor<Members>,
): Mixin<Members, Base> {
	const apply = (<B extends Base>(Base: B) => {
		const Mixed = define(Base) as B & Constructor<Members>;
		mixins.set(Mixed.prototype, apply);
		return Mixed;
	}) as Mixin<Members, Base>;
	return Object.defineProperty(apply, Symbol.hasInstance, {
		value: (value: unknown): value is Members => {
			if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
				return false;
			}
			for (let proto = Object.getPrototypeOf(value); proto; proto = Object.getPrototypeOf(proto)) {
				if (mixins.get(proto) === apply) {
					return true;
				}
			}
			return false;
		},
	});
}

/** Apply mixins in order, so later mixins override earlier ones. */
export function mixin<Base extends Constructor<any>, const Mixins extends Mixin<unknown, Base>[]>(
	Base: Base,
	mixins: Mixins,
): Mixed<Base, Mixins> {
	let Mixed: Base = Base;
	for (const apply of mixins) {
		Mixed = apply(Mixed);
	}
	return Mixed as Mixed<Base, Mixins>;
}

export type Constructor<T = object> = abstract new (...args: any[]) => T;

export type Mixin<Members, Base extends Constructor = Constructor> = (<B extends Base>(
	Base: B,
) => B & Constructor<Members>) & {
	[Symbol.hasInstance](value: unknown): value is Members;
};

type Mixed<Base, Mixins> = Mixins extends [Mixin<infer Members, any>, ...infer Rest]
	? Mixed<Base & Constructor<Members>, Rest>
	: Base;

const mixins = new WeakMap<object, Mixin<unknown, Constructor>>();
