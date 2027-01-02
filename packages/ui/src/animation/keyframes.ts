/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import {
	type AnimationKeyframe,
	type CompositeOperation,
	PROPERTY_NAMES,
	parseStyleAttribute,
	serializeDeclarations,
	StyleDocument,
} from '@bomb.sh/css';
import { isOneValue, longhandsOf } from '../css/style.ts';

export type CompositeOperationOrAuto = CompositeOperation | 'auto';

/** A keyframe a script gave, processed: https://drafts.csswg.org/web-animations-1/#processing-a-keyframes-argument */
export interface Keyframe {
	readonly offset: number | null;
	readonly easing: string;
	readonly composite: CompositeOperationOrAuto;
	/** Each valid property's value, serialized, by property name. */
	readonly properties: ReadonlyMap<string, string>;
}

const COMPOSITES = ['replace', 'add', 'accumulate'] as const;
const COMPOSITES_OR_AUTO = [...COMPOSITES, 'auto'] as const;

/**
 * The keyframes a `keyframes` argument describes, with their property values checked and serialized. Throws a
 * TypeError for one that isn't an object, is out of order, or has an offset outside 0 to 1 or an invalid easing,
 * after reading every member, as the spec orders it.
 */
export function processKeyframes(object: unknown): Keyframe[] {
	if (object === null || object === undefined) {
		return [];
	}
	if (typeof object !== 'object' && typeof object !== 'function') {
		throw new TypeError('Keyframes must be an object');
	}
	const method = (object as { [Symbol.iterator]?: unknown })[Symbol.iterator];
	let frames: MutableKeyframe[];
	let unusedEasings: string[] = [];
	if (method !== undefined && method !== null) {
		if (typeof method !== 'function') {
			throw new TypeError('Keyframes[Symbol.iterator] must be a function');
		}
		frames = [];
		for (const item of iterate(object, method)) {
			if (
				item !== null &&
				item !== undefined &&
				typeof item !== 'object' &&
				typeof item !== 'function'
			) {
				throw new TypeError('Each keyframe must be an object');
			}
			frames.push(keyframeOf(item as object | null | undefined));
		}
	} else {
		({ frames, unusedEasings } = propertyIndexed(object));
	}
	let previous = -Infinity;
	for (const { offset } of frames) {
		if (offset === null) continue;
		if (offset < 0 || offset > 1) {
			throw new TypeError(`Keyframe offset ${offset} is not between 0 and 1`);
		}
		if (offset < previous) {
			throw new TypeError('Keyframe offsets must be in order');
		}
		previous = offset;
	}
	const keyframes = frames.map(({ offset, easing, composite, raw }) => {
		const properties = new Map<string, string>();
		for (const [property, value] of raw) {
			const serialized = serializeValue(property, value);
			if (serialized !== undefined) {
				properties.set(property, serialized);
			}
		}
		return { offset, easing: parseEasing(easing), composite, properties };
	});
	for (const easing of unusedEasings) {
		parseEasing(easing);
	}
	return keyframes;
}

/** What css takes for `keyframes`. */
export function engineKeyframes(keyframes: readonly Keyframe[]): AnimationKeyframe[] {
	return keyframes.map(({ offset, easing, composite, properties }) => ({
		offset,
		easing,
		composite,
		properties: Object.fromEntries(properties),
	}));
}

/** `getKeyframes()`'s objects for keyframes a script set, with each keyframe's computed offset from css. */
export function keyframeObjects(
	keyframes: readonly Keyframe[],
	computedOffsets: readonly number[],
): object[] {
	return keyframes.map(({ offset, easing, composite, properties }, index) => {
		const output: Record<string, unknown> = {
			offset,
			computedOffset: computedOffsets[index] ?? offset ?? 0,
			easing,
			composite,
		};
		for (const [property, value] of properties) {
			output[idlNameOf(property)] = value;
		}
		return output;
	});
}

/** `getKeyframes()`'s objects for keyframes css computed, of a CSS animation or transition. */
export function computedKeyframeObjects(
	keyframes: readonly {
		offset: number | null;
		computedOffset: number;
		easing: string;
		composite: CompositeOperationOrAuto;
		properties: Readonly<Record<string, string>>;
	}[],
): object[] {
	return keyframes.map(({ offset, computedOffset, easing, composite, properties }) => {
		const output: Record<string, unknown> = { offset, computedOffset, easing, composite };
		for (const [property, value] of Object.entries(properties)) {
			output[idlNameOf(property)] = value;
		}
		return output;
	});
}

interface MutableKeyframe {
	offset: number | null;
	easing: string;
	composite: CompositeOperationOrAuto;
	/** Property values as given, by property name. */
	raw: Map<string, string>;
}

/** https://drafts.csswg.org/web-animations-1/#process-a-keyframe-like-object, without lists. */
function keyframeOf(input: object | null | undefined): MutableKeyframe {
	// Dictionary members convert in lexicographic order.
	const source = input as Record<string, unknown> | null | undefined;
	const composite = source?.composite;
	const frame: MutableKeyframe = {
		composite:
			composite === undefined ? 'auto' : enumValue(COMPOSITES_OR_AUTO, 'composite')(composite),
		easing: source?.easing === undefined ? 'linear' : domString(source.easing),
		offset: nullableDouble(source?.offset, 'offset'),
		raw: new Map(),
	};
	if (input === null || input === undefined) {
		return frame;
	}
	for (const [name, property] of animationPropertiesOf(input)) {
		frame.raw.set(property, domString((input as Record<string, unknown>)[name]));
	}
	return frame;
}

/** The property-indexed form: https://drafts.csswg.org/web-animations-1/#process-a-keyframes-argument */
function propertyIndexed(input: object): { frames: MutableKeyframe[]; unusedEasings: string[] } {
	const source = input as Record<string, unknown>;
	const composites = listOrOne(source.composite, {
		convert: enumValue(COMPOSITES_OR_AUTO, 'composite'),
	});
	const easings = listOrOne(source.easing, { convert: domString });
	const offsets = listOrOne(source.offset, {
		convert: (value) => nullableDouble(value, 'offset'),
		nullIsOne: true,
	});
	const values = new Map<string, string[]>();
	for (const [name, property] of animationPropertiesOf(input)) {
		const raw = source[name];
		values.set(
			property,
			isIterable(raw) ? [...iterate(raw, raw[Symbol.iterator])].map(domString) : [domString(raw)],
		);
	}

	// Each property's values spread over 0 to 1, merged by offset.
	const byOffset = new Map<number, Map<string, string>>();
	for (const [property, list] of values) {
		list.forEach((value, index) => {
			const at = list.length === 1 ? 1 : index / (list.length - 1);
			let frame = byOffset.get(at);
			if (!frame) {
				frame = new Map();
				byOffset.set(at, frame);
			}
			frame.set(property, value);
		});
	}
	const frames: MutableKeyframe[] = [...byOffset.entries()]
		.toSorted(([a], [b]) => a - b)
		.map(([, raw]) => ({ offset: null, easing: 'linear', composite: 'auto', raw }));

	offsets.slice(0, frames.length).forEach((offset, index) => {
		frames[index]!.offset = offset;
	});
	const cycle = easings.length === 0 ? ['linear'] : easings;
	frames.forEach((frame, index) => {
		frame.easing = cycle[index % cycle.length]!;
	});
	if (composites.length > 0) {
		frames.forEach((frame, index) => {
			frame.composite = composites[index % composites.length]!;
		});
	}
	return { frames, unusedEasings: easings.slice(frames.length) };
}

/**
 * The keyframe members that name animatable properties, or custom properties, in ascending code point order, as
 * [IDL name, property name].
 */
function animationPropertiesOf(input: object): [string, string][] {
	const animatable = animatableProperties();
	const found: [string, string][] = [];
	for (const name of Object.keys(input)) {
		if (name.startsWith('--')) {
			found.push([name, name]);
			continue;
		}
		const property = animatable.get(name);
		if (property !== undefined) {
			found.push([name, property]);
		}
	}
	return found.toSorted(([a], [b]) => (a < b ? -1 : Number(a > b)));
}

let animatable: Map<string, string> | undefined = undefined;

/**
 * The properties css animates, by IDL attribute name: longhands whose animation type isn't "not animatable", and
 * shorthands with one. css takes an animatable property's `initial` in a keyframe and drops any other, so this asks
 * css once rather than keeping a second list.
 */
function animatableProperties(): Map<string, string> {
	if (animatable) return animatable;
	const style = new StyleDocument();
	const { animations } = style;
	const effect = animations.createEffect(null, {
		keyframes: [
			{ properties: Object.fromEntries(PROPERTY_NAMES.map((name) => [name, 'initial'])) },
		],
	});
	const kept = new Set(Object.keys(animations.keyframes(effect)[0]?.properties ?? {}));
	// A longhand beats a shorthand that sets it, so shorthands are asked alone.
	for (const name of PROPERTY_NAMES) {
		if (kept.has(name)) continue;
		animations.setKeyframes(effect, [{ properties: { [name]: 'initial' } }]);
		if (Object.keys(animations.keyframes(effect)[0]?.properties ?? {}).length > 0) {
			kept.add(name);
		}
	}
	animations.releaseEffect(effect);
	animatable = new Map([...kept].map((property) => [idlNameOf(property), property]));
	return animatable;
}

/** https://drafts.csswg.org/web-animations-1/#animation-property-name-to-idl-attribute-name */
export function idlNameOf(property: string): string {
	if (property.startsWith('--')) return property;
	if (property === 'float') return 'cssFloat';
	if (property === 'offset') return 'cssOffset';
	return property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

/** `property: value` serialized as CSSOM serializes a declaration's value, or undefined when it doesn't parse. */
function serializeValue(property: string, value: string): string | undefined {
	if (!isOneValue(value)) return undefined;
	const declarations = parseStyleAttribute(`${property}: ${value}`);
	const longhands = property.startsWith('--') ? [property] : longhandsOf(property);
	if (
		declarations.length === 0 ||
		declarations.some((declaration) => !longhands.includes(declaration.property))
	) {
		return undefined;
	}
	const text = serializeDeclarations(declarations);
	const prefix = `${property}: `;
	return text.startsWith(prefix) && text.endsWith(';') ? text.slice(prefix.length, -1) : undefined;
}

let easingProbe: { style: StyleDocument; effect: number } | undefined = undefined;

/** An easing function as css serializes it. Throws a TypeError for one css can't parse. */
export function parseEasing(easing: string): string {
	easingProbe ??= (() => {
		const style = new StyleDocument();
		return { style, effect: style.animations.createEffect(null) };
	})();
	const { animations } = easingProbe.style;
	try {
		animations.setTiming(easingProbe.effect, { easing });
	} catch {
		throw new TypeError(`Invalid easing: ${easing}`);
	}
	return animations.readEffect(easingProbe.effect).timing.easing;
}

function isIterable(
	value: unknown,
): value is Iterable<unknown> & { [Symbol.iterator]: () => Iterator<unknown> } {
	return (
		value !== null &&
		typeof value === 'object' &&
		typeof (value as { [Symbol.iterator]?: unknown })[Symbol.iterator] === 'function'
	);
}

function* iterate(object: object, method: unknown): Generator<unknown> {
	const iterator = (method as () => Iterator<unknown>).call(object);
	if (iterator === null || (typeof iterator !== 'object' && typeof iterator !== 'function')) {
		throw new TypeError('Keyframes iterator must be an object');
	}
	for (let step = iterator.next(); ; step = iterator.next()) {
		if (step === null || (typeof step !== 'object' && typeof step !== 'function')) {
			throw new TypeError('Iterator result must be an object');
		}
		if (step.done) return;
		yield step.value;
	}
}

/** A `(T or sequence<T>)` member that defaults to an empty list, as a list. */
function listOrOne<T>(
	value: unknown,
	{ convert, nullIsOne = false }: { convert: (value: unknown) => T; nullIsOne?: boolean },
): T[] {
	if (value === undefined) return [];
	if (value === null && nullIsOne) return [convert(null)];
	if (isIterable(value)) return [...iterate(value, value[Symbol.iterator])].map(convert);
	return [convert(value)];
}

export function domString(value: unknown): string {
	if (typeof value === 'symbol') throw new TypeError('Cannot convert a Symbol to a string');
	return `${value as string}`;
}

/** A WebIDL `double?`: null, or a finite number. */
export function nullableDouble(value: unknown, name: string): number | null {
	if (value === null || value === undefined) return null;
	return double(value, name);
}

/** A WebIDL `double`, which must be finite. */
export function double(value: unknown, name: string): number {
	if (typeof value === 'symbol' || typeof value === 'bigint')
		throw new TypeError(`${name} must be a number`);
	const number = Number(value);
	if (!Number.isFinite(number)) throw new TypeError(`${name} must be a finite number`);
	return number;
}

/** Converts a value to the WebIDL enumeration `name`, which has `values`. */
export function enumValue<const T extends readonly string[]>(
	values: T,
	name: string,
): (value: unknown) => T[number] {
	return (value) => {
		const text = domString(value);
		if (!values.includes(text)) throw new TypeError(`${text} is not a valid ${name}`);
		return text as T[number];
	};
}

export { COMPOSITES };
