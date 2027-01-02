/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */

import {
	AnimationError,
	type AnimationChange,
	type AnimationTiming,
	type AnimationTimingOptions,
	type PseudoElement,
	serializeValue,
	type StyleDocument,
} from '@bomb.sh/css';
import { createHTMLDocument, Document, Element, type EventOptions } from '../dom.ts';
import type { StyleDeclaration } from '../css/style.ts';
import { elementOfStyleId, styleDocumentOf, styleIdOf } from '../css/style-document.ts';
import { defineEventHandlers } from '../events/event-handlers.ts';
import { dispatch, DOMEventTarget } from '../events/event-target.ts';
import { finite } from './animation-event.ts';
import {
	COMPOSITES,
	computedKeyframeObjects,
	domString,
	double,
	engineKeyframes,
	enumValue,
	type Keyframe,
	keyframeObjects,
	nullableDouble,
	processKeyframes,
} from './keyframes.ts';

const FILLS = ['none', 'forwards', 'backwards', 'both', 'auto'] as const;
const DIRECTIONS = ['normal', 'reverse', 'alternate', 'alternate-reverse'] as const;
const ITERATION_COMPOSITES = ['replace', 'accumulate'] as const;

/** The pseudo-elements css animates, as `KeyframeEffect.pseudoElement` names them. */
const PSEUDO_ELEMENTS = [
	'::before',
	'::after',
	'::placeholder',
	'::checkmark',
	'::picker-icon',
	'::-webkit-resizer',
] as const satisfies readonly PseudoElement[];

/** Selectors Level 2's single-colon pseudo-elements, which parse as their two-colon forms. */
const LEGACY_PSEUDO_ELEMENTS = [':before', ':after', ':first-letter', ':first-line'];

/**
 * A document's animations as Web Animations sees them: the css model that runs them, the DOM objects made for
 * its numbers, and the playback events waiting for the next frame.
 */
class Host {
	readonly document: Document;
	readonly style: StyleDocument;
	/** Each animation's object, by number. Weak, so one the page drops can be released. */
	readonly animations = new Map<number, WeakRef<Animation>>();
	readonly effects = new Map<number, WeakRef<KeyframeEffect>>();
	/** Animations that can still settle a promise or fire an event, which keep their objects alive as browsers do. */
	readonly held = new Set<Animation>();
	/** The document timeline's time: the last frame's, in ms, or null before the first. */
	time: number | null = null;
	/** Playback events to fire at the next frame, with the time each was scheduled for. */
	events: { target: Animation; event: AnimationPlaybackEvent; time: number | null }[] = [];
	#timeline: DocumentTimeline | undefined = undefined;
	#flushing = false;

	constructor(document: Document) {
		this.document = document;
		this.style = styleDocumentOf(document);
		// The document timeline is active from the start, as a browser's is once its document exists, rather than
		// from the first frame. ui's frame clocks count on performance's timebase.
		this.time = performance.now();
		this.style.setTime(this.time);
	}

	get api(): StyleDocument['animations'] {
		return this.style.animations;
	}

	get timeline(): DocumentTimeline {
		this.#timeline ??= createDocumentTimeline(this, 0);
		return this.#timeline;
	}

	/** Takes the changes in a microtask, as a DOM settles `finished`. */
	flushSoon(): void {
		if (this.#flushing) return;
		this.#flushing = true;
		queueMicrotask(() => {
			this.#flushing = false;
			this.flush();
		});
	}

	/** Settles the promises and queues the events of what happened since the last call. Returns how many. */
	flush(): number {
		const changes = this.api.takeChanges();
		for (const change of changes) {
			const animation = this.animations.get(change.animation)?.deref();
			if (animation) applyChange(animation, change);
		}
		return changes.length;
	}

	/** Asks the document for a frame, in which css shows what a script changed. */
	requestFrame(): void {
		this.document.notify([]);
	}
}

const hosts = new WeakMap<Document, Host>();

function hostOf(document: Document): Host {
	let host = hosts.get(document);
	if (!host) {
		host = new Host(document);
		hosts.set(document, host);
	}
	return host;
}

let scratch: Document | undefined = undefined;

/** The host of the current global object's document, or of a document of its own without one. */
function currentHost(): Host {
	const global = (globalThis as { document?: unknown }).document;
	if (global instanceof Document) return hostOf(global);
	scratch ??= createHTMLDocument(() => {});
	return hostOf(scratch);
}

/** Moves the document timeline of `document` to its frame's time and settles what that finished. */
export function advanceAnimations(document: Document, now: number): number {
	const host = hostOf(document);
	host.style.setTime(now);
	host.time = now;
	return host.flush();
}

/**
 * The playback events waiting to fire at `document`'s animations, in the order they fire: by the time they were
 * scheduled for, the unscheduled first.
 */
export function takePlaybackEvents(document: Document): () => void {
	const host = hosts.get(document);
	if (!host || host.events.length === 0) return () => {};
	const events = host.events.toSorted((a, b) => (a.time ?? -Infinity) - (b.time ?? -Infinity));
	host.events = [];
	return () => {
		for (const { target, event } of events) {
			dispatch(target, { event, isTrusted: true });
		}
	};
}

/** Whether any animation of `document` is pending, running, or has events to fire. */
export function hasPendingPlaybackEvents(document: Document): boolean {
	return (hosts.get(document)?.events.length ?? 0) > 0;
}

// ---- Errors ----

/** Runs a css call, turning its errors into the DOM's. */
function call<T>(run: () => T, { pseudo = 'InvalidStateError' } = {}): T {
	try {
		return run();
	} catch (error) {
		if (error instanceof AnimationError) {
			if (error.reason === 'value') throw new TypeError(error.message, { cause: error });
			throw new DOMException(
				error.message,
				error.message.includes('pseudo-element') ? pseudo : 'InvalidStateError',
			);
		}
		throw error;
	}
}

// ---- Promises ----

interface Deferred {
	readonly promise: Promise<Animation>;
	resolve(value: Animation): void;
	reject(reason: unknown): void;
	state: 'pending' | 'resolved' | 'rejected';
}

function deferred(): Deferred {
	const { promise, resolve, reject } = Promise.withResolvers<Animation>();
	const slot: Deferred = {
		promise,
		state: 'pending',
		resolve(value) {
			if (slot.state !== 'pending') return;
			slot.state = 'resolved';
			resolve(value);
		},
		reject(reason) {
			if (slot.state !== 'pending') return;
			slot.state = 'rejected';
			// [[PromiseIsHandled]]: a canceled animation's promise reports nothing unless a script waits on it.
			promise.catch(() => {});
			reject(reason);
		},
	};
	return slot;
}

function resolved(animation: Animation): Deferred {
	const slot = deferred();
	slot.resolve(animation);
	return slot;
}

function abortError(): DOMException {
	return new DOMException('The animation was canceled', 'AbortError');
}

// ---- Lifetimes ----

const animationCleanup = new FinalizationRegistry<{
	host: Host;
	id: number;
	ref: WeakRef<Animation>;
}>(({ host, id, ref }) => {
	if (host.animations.get(id) !== ref) return;
	host.animations.delete(id);
	host.api.release(id);
});

const effectCleanup = new FinalizationRegistry<{
	host: Host;
	id: number;
	ref: WeakRef<KeyframeEffect>;
}>(({ host, id, ref }) => {
	if (host.effects.get(id) !== ref) return;
	host.effects.delete(id);
	host.api.releaseEffect(id);
});

// ---- Timelines ----

/** Set while ui makes an object whose interface has no constructor of its own. */
let internal = false;

function construct<T>(make: () => T): T {
	internal = true;
	try {
		return make();
	} finally {
		internal = false;
	}
}

function illegalConstructor(): never {
	throw new TypeError('Illegal constructor');
}

/** https://drafts.csswg.org/web-animations-1/#the-animationtimeline-interface */
export class AnimationTimeline {
	constructor() {
		if (!internal && new.target === AnimationTimeline) illegalConstructor();
	}

	get currentTime(): number | null {
		return null;
	}
}

let timelineSlot: (timeline: DocumentTimeline) => { host: Host; origin: number };

/** https://drafts.csswg.org/web-animations-1/#the-documenttimeline-interface */
export class DocumentTimeline extends AnimationTimeline {
	#host: Host;
	#origin: number;

	static {
		timelineSlot = (timeline) => ({ host: timeline.#host, origin: timeline.#origin });
	}

	constructor(options: { originTime?: number } = {}) {
		super();
		options ??= {};
		this.#origin = finite(options.originTime ?? 0, 'originTime');
		this.#host = pendingTimelineHost ?? currentHost();
	}

	override get currentTime(): number | null {
		return this.#host.time === null ? null : this.#host.time - this.#origin;
	}
}

let pendingTimelineHost: Host | undefined = undefined;

function createDocumentTimeline(host: Host, origin: number): DocumentTimeline {
	pendingTimelineHost = host;
	try {
		return new DocumentTimeline({ originTime: origin });
	} finally {
		pendingTimelineHost = undefined;
	}
}

/** The css timeline an animation on `timeline` runs on. css has only the document's. */
function engineTimeline(timeline: AnimationTimeline | null, host: Host): 'document' | null {
	if (timeline === null) return null;
	if (!(timeline instanceof DocumentTimeline)) {
		throw new TypeError('Animation.timeline must be an AnimationTimeline or null');
	}
	const slot = timelineSlot(timeline);
	if (slot.host !== host || slot.origin !== 0) {
		throw new DOMException(
			"Only the animation's own document timeline is supported",
			'NotSupportedError',
		);
	}
	return 'document';
}

// ---- Effects ----

interface EffectSlot {
	host: Host;
	id: number;
	/** The keyframes a script set, as it gave them, or undefined for a CSS animation's or transition's own. */
	keyframes: Keyframe[] | undefined;
	/** The animation that has it, if any. */
	owner: Animation | undefined;
}

const effectSlots = new WeakMap<AnimationEffect, EffectSlot>();

/** An effect's slot for one of its members: a CSS animation's or transition's follows style, as `live` does. */
function liveEffect(effect: AnimationEffect): EffectSlot {
	const slot = slotOf(effect);
	if (slot.keyframes === undefined) flushStyle(slot.host);
	return slot;
}

function slotOf(effect: AnimationEffect): EffectSlot {
	const slot = effectSlots.get(effect);
	if (!slot) throw new TypeError('Illegal invocation');
	return slot;
}

function registerEffect(effect: KeyframeEffect, slot: EffectSlot): void {
	effectSlots.set(effect, slot);
	const ref = new WeakRef(effect);
	slot.host.effects.set(slot.id, ref);
	effectCleanup.register(effect, { host: slot.host, id: slot.id, ref }, effect);
}

/** The object for css effect `id`, made the first time it is asked for. */
function effectOf(host: Host, id: number): KeyframeEffect {
	const known = host.effects.get(id)?.deref();
	if (known) return known;
	const effect = construct(() => new KeyframeEffect(null));
	registerEffect(effect, { host, id, keyframes: undefined, owner: undefined });
	return effect;
}

/**
 * Remakes `effect` in `host`, which another document's animation or target needs: css keeps each document's
 * animations apart. Only a script's effect moves, and only while no animation of its old document has it.
 */
function moveEffect(effect: KeyframeEffect, host: Host): void {
	const slot = slotOf(effect);
	if (slot.host === host) return;
	if (slot.keyframes === undefined || slot.owner !== undefined) {
		throw new DOMException(
			"Can't move an animation effect to another document",
			'NotSupportedError',
		);
	}
	const { timing, pseudoElement } = slot.host.api.readEffect(slot.id);
	const target = effect.target;
	const id = host.api.createEffect(
		target && target.ownerDocument === host.document ? styleIdOf(target) : null,
		{
			keyframes: engineKeyframes(slot.keyframes),
			pseudoElement,
			...timing,
		},
	);
	effectCleanup.unregister(effect);
	slot.host.effects.delete(slot.id);
	slot.host.api.releaseEffect(slot.id);
	registerEffect(effect, { ...slot, host, id });
}

/** The converted members of an `EffectTiming` dictionary that were given. */
function effectTimingOf(
	input: unknown,
	{ defaults }: { defaults: boolean },
): AnimationTimingOptions {
	if (input === null || input === undefined) return {};
	if (typeof input !== 'object' && typeof input !== 'function') {
		throw new TypeError('Effect timing must be an object');
	}
	const source = input as Record<string, unknown>;
	const timing: { -readonly [K in keyof AnimationTiming]?: AnimationTiming[K] } = {};
	// Dictionary members convert in lexicographic order.
	if (source.delay !== undefined) timing.delay = double(source.delay, 'delay');
	if (source.direction !== undefined)
		timing.direction = enumValue(DIRECTIONS, 'direction')(source.direction);
	if (source.duration !== undefined) timing.duration = durationOf(source.duration);
	if (source.easing !== undefined) timing.easing = domString(source.easing);
	if (source.endDelay !== undefined) timing.endDelay = double(source.endDelay, 'endDelay');
	if (source.fill !== undefined) timing.fill = enumValue(FILLS, 'fill')(source.fill);
	if (source.iterationStart !== undefined) {
		timing.iterationStart = double(source.iterationStart, 'iterationStart');
	}
	if (source.iterations !== undefined) timing.iterations = unrestrictedDouble(source.iterations);
	void defaults;
	return timing;
}

/** `(unrestricted double or CSSNumericValue or DOMString) duration`: a number, or `auto`. */
function durationOf(value: unknown): number | 'auto' {
	if (typeof value === 'string' || (typeof value === 'object' && value !== null)) {
		const text = domString(value);
		if (text !== 'auto') throw new TypeError(`${text} is not a valid duration`);
		return 'auto';
	}
	const number = unrestrictedDouble(value);
	if (Number.isNaN(number) || number < 0) throw new TypeError(`${number} is not a valid duration`);
	return number;
}

function unrestrictedDouble(value: unknown): number {
	if (typeof value === 'symbol' || typeof value === 'bigint')
		throw new TypeError('Expected a number');
	return Number(value);
}

/** A `KeyframeEffectOptions` or `KeyframeAnimationOptions`, or a number that is the duration. */
interface EffectOptions {
	timing: AnimationTimingOptions;
	pseudoElement: PseudoElement | null;
	id: string;
	/** Undefined when the options don't name one. */
	timeline: AnimationTimeline | null | undefined;
}

function effectOptionsOf(options: unknown, { animation }: { animation: boolean }): EffectOptions {
	const result: EffectOptions = { timing: {}, pseudoElement: null, id: '', timeline: undefined };
	if (options === null || options === undefined) return result;
	if (typeof options !== 'object' && typeof options !== 'function') {
		const duration = unrestrictedDouble(options);
		if (Number.isNaN(duration) || duration < 0)
			throw new TypeError(`${duration} is not a valid duration`);
		result.timing = { duration };
		return result;
	}
	const source = options as Record<string, unknown>;
	result.timing = effectTimingOf(source, { defaults: true });
	if (source.composite !== undefined) {
		result.timing = {
			...result.timing,
			composite: enumValue(COMPOSITES, 'composite')(source.composite),
		};
	}
	if (source.iterationComposite !== undefined) {
		result.timing = {
			...result.timing,
			iterationComposite: enumValue(
				ITERATION_COMPOSITES,
				'iterationComposite',
			)(source.iterationComposite),
		};
	}
	const pseudo = source.pseudoElement;
	const pseudoText = pseudo === undefined || pseudo === null ? null : domString(pseudo);
	if (animation) {
		if (source.id !== undefined) result.id = domString(source.id);
		if ('timeline' in source) {
			const timeline = source.timeline;
			if (timeline !== undefined && timeline !== null && !(timeline instanceof AnimationTimeline)) {
				throw new TypeError('timeline must be an AnimationTimeline or null');
			}
			result.timeline = (timeline as AnimationTimeline | null | undefined) ?? null;
			if (timeline === undefined) result.timeline = undefined;
		}
	}
	result.pseudoElement = parsePseudoElement(pseudoText);
	return result;
}

/**
 * https://drafts.csswg.org/web-animations-1/#dom-keyframeeffect-pseudoelement: a pseudo-element css animates,
 * with Selectors Level 2's single colon allowed. Any other is a SyntaxError, as is one css has no support for.
 */
function parsePseudoElement(value: string | null): PseudoElement | null {
	if (value === null) return null;
	let name = value.toLowerCase();
	if (LEGACY_PSEUDO_ELEMENTS.includes(name)) name = `:${name}`;
	if (!(PSEUDO_ELEMENTS as readonly string[]).includes(name)) {
		throw new DOMException(`${value} is not a supported pseudo-element`, 'SyntaxError');
	}
	return name as PseudoElement;
}

function targetOf(value: unknown): Element | null {
	if (value === null || value === undefined) return null;
	if (!(value instanceof Element)) throw new TypeError('target must be an Element or null');
	return value;
}

function keyframesArgument(value: unknown): Keyframe[] {
	if (
		value !== null &&
		value !== undefined &&
		typeof value !== 'object' &&
		typeof value !== 'function'
	) {
		throw new TypeError('keyframes must be an object or null');
	}
	return processKeyframes(value);
}

/** Makes `effect` a new css effect: its target, keyframes and options, in its target's document by default. */
interface EffectInit extends Pick<EffectOptions, 'timing' | 'pseudoElement'> {
	target: Element | null;
	keyframes: Keyframe[];
	host?: Host;
}

function initEffect(
	effect: KeyframeEffect,
	{
		target,
		keyframes,
		timing,
		pseudoElement,
		host = target ? hostOf(target.ownerDocument) : currentHost(),
	}: EffectInit,
): KeyframeEffect {
	const id = call(() =>
		host.api.createEffect(target ? styleIdOf(target) : null, {
			keyframes: engineKeyframes(keyframes),
			pseudoElement,
			...timing,
		}),
	);
	registerEffect(effect, { host, id, keyframes, owner: undefined });
	return effect;
}

function createEffect(init: EffectInit): KeyframeEffect {
	return initEffect(
		construct(() => new KeyframeEffect(null)),
		init,
	);
}

/** https://drafts.csswg.org/web-animations-1/#the-animationeffect-interface */
export class AnimationEffect {
	constructor() {
		if (new.target === AnimationEffect) illegalConstructor();
	}

	getTiming(): object {
		const { host, id } = liveEffect(this);
		const { timing } = host.api.readEffect(id);
		return {
			delay: timing.delay,
			endDelay: timing.endDelay,
			fill: timing.fill,
			iterationStart: timing.iterationStart,
			iterations: timing.iterations,
			duration: timing.duration,
			direction: timing.direction,
			easing: timing.easing,
		};
	}

	getComputedTiming(): object {
		const { host, id } = liveEffect(this);
		const state = host.api.readEffect(id);
		const { timing } = state;
		return {
			// An effect outside a group starts at its animation's start: https://drafts.csswg.org/web-animations-2/#dom-computedeffecttiming-starttime
			startTime: 0,
			delay: timing.delay,
			endDelay: timing.endDelay,
			fill: timing.fill === 'auto' ? 'none' : timing.fill,
			iterationStart: timing.iterationStart,
			iterations: timing.iterations,
			duration: timing.duration === 'auto' ? 0 : timing.duration,
			direction: timing.direction,
			easing: timing.easing,
			endTime: state.endTime,
			activeDuration: state.activeDuration,
			localTime: state.localTime,
			progress: state.progress,
			currentIteration: state.currentIteration,
		};
	}

	updateTiming(timing: unknown = {}): void {
		const slot = liveEffect(this);
		const changes = effectTimingOf(timing, { defaults: false });
		call(() => slot.host.api.setTiming(slot.id, changes));
		changed(slot);
	}
}

/** After a change to an effect: its animation's promises may change, and the next frame shows it. */
function changed(slot: EffectSlot): void {
	if (slot.owner) syncAnimation(slot.owner);
	slot.host.flushSoon();
	slot.host.requestFrame();
}

/** https://drafts.csswg.org/web-animations-1/#the-keyframeeffect-interface */
export class KeyframeEffect extends AnimationEffect {
	constructor(target: Element | KeyframeEffect | null, keyframes?: unknown, options: unknown = {}) {
		super();
		if (internal) return;
		if (arguments.length === 1) {
			if (!(target instanceof KeyframeEffect)) {
				throw new TypeError('KeyframeEffect requires a source effect, or a target and keyframes');
			}
			copyEffect(this, target);
			return;
		}
		if (arguments.length === 0)
			throw new TypeError('KeyframeEffect requires a target and keyframes');
		const element = targetOf(target);
		if (
			keyframes !== null &&
			keyframes !== undefined &&
			typeof keyframes !== 'object' &&
			typeof keyframes !== 'function'
		) {
			throw new TypeError('keyframes must be an object or null');
		}
		// WebIDL converts the options before the constructor reads the keyframes.
		const converted = effectOptionsOf(options, { animation: false });
		initEffect(this, { target: element, keyframes: processKeyframes(keyframes), ...converted });
	}

	get target(): Element | null {
		const { host, id } = liveEffect(this);
		const element = host.api.readEffect(id).element;
		return element === null ? null : (elementOfStyleId(host.document, element) ?? null);
	}

	set target(value: Element | null) {
		const element = targetOf(value);
		const slot = liveEffect(this);
		if (element && element.ownerDocument !== slot.host.document) {
			moveEffect(this, hostOf(element.ownerDocument));
		}
		const moved = liveEffect(this);
		call(() => moved.host.api.setElement(moved.id, element ? styleIdOf(element) : null));
		changed(moved);
	}

	get pseudoElement(): string | null {
		const { host, id } = liveEffect(this);
		return host.api.readEffect(id).pseudoElement;
	}

	set pseudoElement(value: string | null) {
		const pseudo = parsePseudoElement(value === null ? null : domString(value));
		const slot = liveEffect(this);
		call(() => slot.host.api.setPseudoElement(slot.id, pseudo));
		changed(slot);
	}

	get composite(): string {
		const { host, id } = liveEffect(this);
		return host.api.readEffect(id).timing.composite;
	}

	set composite(value: string) {
		const composite = enumValue(COMPOSITES, 'composite')(value);
		const slot = liveEffect(this);
		call(() => slot.host.api.setTiming(slot.id, { composite }));
		changed(slot);
	}

	get iterationComposite(): string {
		const { host, id } = liveEffect(this);
		return host.api.readEffect(id).timing.iterationComposite;
	}

	set iterationComposite(value: string) {
		const iterationComposite = enumValue(ITERATION_COMPOSITES, 'iterationComposite')(value);
		const slot = liveEffect(this);
		call(() => slot.host.api.setTiming(slot.id, { iterationComposite }));
		changed(slot);
	}

	getKeyframes(): object[] {
		const { host, id, keyframes } = liveEffect(this);
		if (keyframes === undefined) {
			// A CSS animation's or transition's, with their computed values.
			return computedKeyframeObjects(host.api.keyframes(id));
		}
		return keyframeObjects(keyframes, computedOffsets(keyframes));
	}

	setKeyframes(keyframes: unknown): void {
		const processed = keyframesArgument(keyframes);
		const slot = liveEffect(this);
		call(() => slot.host.api.setKeyframes(slot.id, engineKeyframes(processed)));
		slot.keyframes = processed;
		changed(slot);
	}
}

/** https://drafts.csswg.org/web-animations-1/#compute-missing-keyframe-offsets */
function computedOffsets(keyframes: readonly Keyframe[]): number[] {
	const offsets = keyframes.map(({ offset }) => offset);
	if (offsets.length > 1 && offsets[0] === null) offsets[0] = 0;
	if (offsets.length > 0 && offsets.at(-1) === null) offsets[offsets.length - 1] = 1;
	let start = 0;
	for (let index = 1; index < offsets.length; index++) {
		if (offsets[index] === null) continue;
		const from = offsets[start]!;
		const to = offsets[index]!;
		for (let between = start + 1; between < index; between++) {
			offsets[between] = from + ((to - from) * (between - start)) / (index - start);
		}
		start = index;
	}
	return offsets as number[];
}

function copyEffect(effect: KeyframeEffect, source: KeyframeEffect): void {
	const slot = slotOf(source);
	const { timing, pseudoElement } = slot.host.api.readEffect(slot.id);
	const keyframes = slot.keyframes ?? keyframesOfComputed(slot);
	initEffect(effect, { target: source.target, keyframes, timing, pseudoElement, host: slot.host });
}

/** A CSS animation's computed keyframes, as a script's, for a copy of its effect. */
function keyframesOfComputed({ host, id }: EffectSlot): Keyframe[] {
	return host.api.keyframes(id).map(({ offset, easing, composite, properties }) => ({
		offset,
		easing,
		composite,
		properties: new Map(Object.entries(properties)),
	}));
}

// ---- Animations ----

interface AnimationSlot {
	host: Host;
	id: number;
	name: string;
	ready: Deferred;
	finished: Deferred;
	/** The timeline object a script set, when it isn't the document's default. */
	timeline: DocumentTimeline | undefined;
}

const animationSlots = new WeakMap<Animation, AnimationSlot>();

function animationSlotOf(animation: Animation): AnimationSlot {
	const slot = animationSlots.get(animation);
	if (!slot) throw new TypeError('Illegal invocation');
	return slot;
}

function registerAnimation(animation: Animation, { host, id }: { host: Host; id: number }): void {
	animationSlots.set(animation, {
		host,
		id,
		name: '',
		ready: resolved(animation),
		finished: deferred(),
		timeline: undefined,
	});
	const ref = new WeakRef(animation);
	host.animations.set(id, ref);
	animationCleanup.register(animation, { host, id, ref }, animation);
}

/** The object for css animation `id`, made the first time it is asked for, as its kind's interface. */
function animationOf(host: Host, id: number): Animation {
	const known = host.animations.get(id)?.deref();
	if (known) return known;
	const { kind } = host.api.read(id);
	const Kind = {
		script: Animation,
		'css-animation': CSSAnimation,
		'css-transition': CSSTransition,
	}[kind];
	const animation = construct(() => new Kind());
	registerAnimation(animation, { host, id });
	const effect = host.api.getEffect(id);
	if (effect !== null) slotOf(effectOf(host, effect)).owner = animation;
	syncAnimation(animation);
	return animation;
}

/**
 * Brings an animation's promises in line with its state, as the spec's steps replace them: a new `ready` when it
 * becomes pending, and a new `finished` once it is no longer finished. Keeps its object alive while it can still
 * settle one or fire an event.
 */
function syncAnimation(animation: Animation): void {
	const slot = animationSlotOf(animation);
	const state = slot.host.api.read(slot.id);
	if (state.pending && slot.ready.state !== 'pending') slot.ready = deferred();
	if (state.playState !== 'finished' && slot.finished.state === 'resolved')
		slot.finished = deferred();
	const effect = slot.host.api.getEffect(slot.id);
	const inEffect = effect !== null && slot.host.api.readEffect(effect).progress !== null;
	const running =
		state.playState !== 'idle' &&
		state.replaceState !== 'removed' &&
		(state.playState !== 'finished' || inEffect);
	if (running) slot.host.held.add(animation);
	else slot.host.held.delete(animation);
}

function applyChange(animation: Animation, change: AnimationChange): void {
	const slot = animationSlotOf(animation);
	const { host } = slot;
	const queue = (type: string, currentTime: number | null): void => {
		host.events.push({
			target: animation,
			event: new AnimationPlaybackEvent(type, { currentTime, timelineTime: host.time }),
			time: change.time,
		});
		host.requestFrame();
	};
	switch (change.type) {
		case 'ready':
			slot.ready.resolve(animation);
			break;
		case 'finish':
			slot.finished.resolve(animation);
			queue('finish', host.api.read(slot.id).currentTime);
			break;
		case 'cancel':
			if (slot.ready.state === 'pending') {
				slot.ready.reject(abortError());
				slot.ready = resolved(animation);
			}
			slot.finished.reject(abortError());
			slot.finished = deferred();
			queue('cancel', null);
			break;
		case 'remove':
			queue('remove', host.api.read(slot.id).currentTime);
			break;
	}
	syncAnimation(animation);
}

/**
 * An animation's slot for one of its members. A CSS animation's or transition's state follows style, so style
 * changes not yet processed are processed first, as CSS Animations 2 and CSS Transitions 2 require.
 */
function live(animation: Animation): AnimationSlot {
	const slot = animationSlotOf(animation);
	if (animation instanceof CSSAnimation || animation instanceof CSSTransition) {
		flushStyle(slot.host);
	}
	return slot;
}

/** Processes pending style changes, and takes what they did to animations in a microtask. */
function flushStyle(host: Host): void {
	// Layout still gets the elements that restyled: their Build marks stay set.
	host.style.update();
	host.flushSoon();
}

/** After a script's call: promises follow, changes are taken, and the next frame shows it. */
function afterCall(animation: Animation, { now = false } = {}): void {
	const { host } = animationSlotOf(animation);
	syncAnimation(animation);
	if (now) host.flush();
	else host.flushSoon();
	host.requestFrame();
}

/** https://drafts.csswg.org/web-animations-1/#the-animation-interface */
export class Animation extends DOMEventTarget {
	declare oncancel: ((this: Animation, event: AnimationPlaybackEvent) => unknown) | null;
	declare onfinish: ((this: Animation, event: AnimationPlaybackEvent) => unknown) | null;
	declare onremove: ((this: Animation, event: AnimationPlaybackEvent) => unknown) | null;

	constructor(effect: AnimationEffect | null = null, timeline?: AnimationTimeline | null) {
		super();
		if (internal) return;
		if (effect !== null && !(effect instanceof KeyframeEffect)) {
			throw new TypeError('effect must be an AnimationEffect or null');
		}
		if (timeline !== undefined && timeline !== null && !(timeline instanceof AnimationTimeline)) {
			throw new TypeError('timeline must be an AnimationTimeline or null');
		}
		const host =
			timeline instanceof DocumentTimeline
				? timelineSlot(timeline).host
				: timeline === null && effect
					? slotOf(effect).host
					: currentHost();
		const engine = timeline === undefined ? 'document' : engineTimeline(timeline, host);
		if (effect) takeEffect(effect, host);
		const id = host.api.create(effect ? slotOf(effect).id : null, { timeline: engine });
		registerAnimation(this, { host, id });
		if (effect) slotOf(effect).owner = this;
		if (timeline instanceof DocumentTimeline && timeline !== host.timeline) {
			live(this).timeline = timeline;
		}
	}

	get id(): string {
		return live(this).name;
	}

	set id(value: string) {
		live(this).name = domString(value);
	}

	get effect(): AnimationEffect | null {
		const { host, id } = live(this);
		const effect = host.api.getEffect(id);
		return effect === null ? null : effectOf(host, effect);
	}

	set effect(value: AnimationEffect | null) {
		if (value !== null && !(value instanceof KeyframeEffect)) {
			throw new TypeError('effect must be an AnimationEffect or null');
		}
		const slot = live(this);
		const previous = this.effect;
		if (value) takeEffect(value, slot.host);
		call(() => slot.host.api.setEffect(slot.id, value ? slotOf(value).id : null));
		if (previous) slotOf(previous).owner = undefined;
		if (value) slotOf(value).owner = this;
		afterCall(this);
	}

	get timeline(): AnimationTimeline | null {
		const slot = live(this);
		if (slot.host.api.read(slot.id).timeline === null) return null;
		return slot.timeline ?? slot.host.timeline;
	}

	set timeline(value: AnimationTimeline | null) {
		const slot = live(this);
		const engine = engineTimeline(value, slot.host);
		call(() => slot.host.api.setTimeline(slot.id, engine));
		slot.timeline =
			value instanceof DocumentTimeline && value !== slot.host.timeline ? value : undefined;
		afterCall(this);
	}

	get startTime(): number | null {
		const { host, id } = live(this);
		return host.api.read(id).startTime;
	}

	set startTime(value: number | null) {
		const time = nullableDouble(value, 'startTime');
		const { host, id } = live(this);
		call(() => host.api.setStartTime(id, time));
		afterCall(this);
	}

	get currentTime(): number | null {
		const { host, id } = live(this);
		return host.api.read(id).currentTime;
	}

	set currentTime(value: number | null) {
		const time = nullableDouble(value, 'currentTime');
		const { host, id } = live(this);
		call(() => host.api.setCurrentTime(id, time));
		afterCall(this);
	}

	get playbackRate(): number {
		const { host, id } = live(this);
		return host.api.read(id).playbackRate;
	}

	set playbackRate(value: number) {
		const rate = double(value, 'playbackRate');
		const { host, id } = live(this);
		call(() => host.api.setPlaybackRate(id, rate));
		afterCall(this);
	}

	get playState(): string {
		const { host, id } = live(this);
		return host.api.read(id).playState;
	}

	get replaceState(): string {
		const { host, id } = live(this);
		return host.api.read(id).replaceState;
	}

	get pending(): boolean {
		const { host, id } = live(this);
		return host.api.read(id).pending;
	}

	get ready(): Promise<Animation> {
		return live(this).ready.promise;
	}

	get finished(): Promise<Animation> {
		return live(this).finished.promise;
	}

	cancel(): void {
		const { host, id } = live(this);
		call(() => host.api.cancel(id));
		// The promises are rejected, and the event queued, before cancel() returns.
		afterCall(this, { now: true });
	}

	finish(): void {
		const { host, id } = live(this);
		call(() => host.api.finish(id));
		// finish() settles `finished` at once.
		afterCall(this, { now: true });
	}

	play(): void {
		const { host, id } = live(this);
		call(() => host.api.play(id));
		afterCall(this);
	}

	pause(): void {
		const { host, id } = live(this);
		call(() => host.api.pause(id));
		afterCall(this);
	}

	updatePlaybackRate(playbackRate: number): void {
		const rate = double(playbackRate, 'playbackRate');
		const { host, id } = live(this);
		call(() => host.api.updatePlaybackRate(id, rate));
		afterCall(this);
	}

	reverse(): void {
		const { host, id } = live(this);
		call(() => host.api.reverse(id));
		afterCall(this);
	}

	persist(): void {
		const { host, id } = live(this);
		call(() => host.api.persist(id));
		afterCall(this);
	}

	/** https://drafts.csswg.org/web-animations-1/#dom-animation-commitstyles */
	commitStyles(): void {
		const { host, id } = live(this);
		const effect = this.effect as KeyframeEffect | null;
		const target = effect?.target ?? null;
		if (!target || effect?.pseudoElement !== null || !('style' in target)) {
			throw new DOMException(
				'The animation has no element to commit styles to',
				'NoModificationAllowedError',
			);
		}
		if (!isRendered(target)) {
			throw new DOMException("The animation's target isn't rendered", 'InvalidStateError');
		}
		const declarations = call(() => host.api.committedStyles(id), {
			pseudo: 'NoModificationAllowedError',
		});
		const style = (target as Element & { style: StyleDeclaration }).style;
		for (const { property, value } of declarations) {
			style.setProperty(property, serializeValue(value));
		}
	}
}

/** Gives `effect` to an animation of `host`, remaking it there first if it is another document's. */
function takeEffect(effect: KeyframeEffect, host: Host): void {
	const slot = slotOf(effect);
	if (slot.host !== host) moveEffect(effect, host);
	const owner = slotOf(effect).owner;
	// An effect belongs to one animation: css takes it from the one that had it.
	if (owner) queueMicrotask(() => syncAnimation(owner));
	slotOf(effect).owner = undefined;
}

/** Being rendered, for commitStyles(): in the document, with no `display: none` on it or an ancestor. */
function isRendered(element: Element): boolean {
	if (!element.isConnected) return false;
	const { style } = hostOf(element.ownerDocument);
	for (let current: Element | null = element; current; current = current.parentElement) {
		if (style.computedStyle(styleIdOf(current)).getPropertyValue('display') === 'none')
			return false;
	}
	return true;
}

defineEventHandlers(Animation.prototype, ['cancel', 'finish', 'remove']);

for (const [name, Interface] of Object.entries({
	AnimationTimeline,
	DocumentTimeline,
	AnimationEffect,
	KeyframeEffect,
	Animation,
})) {
	Object.defineProperty(Interface.prototype, Symbol.toStringTag, {
		value: name,
		configurable: true,
	});
}

/** https://drafts.csswg.org/css-animations-2/#the-CSSAnimation-interface */
export class CSSAnimation extends Animation {
	static {
		Object.defineProperty(this.prototype, Symbol.toStringTag, {
			value: 'CSSAnimation',
			configurable: true,
		});
	}

	constructor() {
		if (!internal) illegalConstructor();
		super();
	}

	get animationName(): string {
		const { host, id } = live(this);
		return host.api.read(id).name ?? '';
	}
}

/** https://drafts.csswg.org/css-transitions-2/#the-CSSTransition-interface */
export class CSSTransition extends Animation {
	static {
		Object.defineProperty(this.prototype, Symbol.toStringTag, {
			value: 'CSSTransition',
			configurable: true,
		});
	}

	constructor() {
		if (!internal) illegalConstructor();
		super();
	}

	get transitionProperty(): string {
		const { host, id } = live(this);
		return host.api.read(id).name ?? '';
	}
}

export interface AnimationPlaybackEventInit extends EventOptions {
	currentTime?: number | null;
	timelineTime?: number | null;
}

/** https://drafts.csswg.org/web-animations-1/#the-animationplaybackevent-interface */
export class AnimationPlaybackEvent extends Event {
	static {
		Object.defineProperty(this.prototype, Symbol.toStringTag, {
			value: 'AnimationPlaybackEvent',
			configurable: true,
		});
	}

	readonly #currentTime: number | null;
	readonly #timelineTime: number | null;

	constructor(type: string, options: AnimationPlaybackEventInit = {}) {
		if (arguments.length === 0) throw new TypeError('AnimationPlaybackEvent requires a type');
		options ??= {};
		super(type, options);
		this.#currentTime = nullableDouble(options.currentTime, 'currentTime');
		this.#timelineTime = nullableDouble(options.timelineTime, 'timelineTime');
	}

	get currentTime(): number | null {
		return this.#currentTime;
	}

	get timelineTime(): number | null {
		return this.#timelineTime;
	}
}

// ---- Animatable and DocumentOrShadowRoot ----

/** https://drafts.csswg.org/web-animations-1/#dom-animatable-animate */
// oxlint-disable-next-line bombshell-dev/max-params -- Element.animate takes two positional arguments besides `this`.
function animate(this: Element, keyframes: unknown, options: unknown = {}): Animation {
	if (!(this instanceof Element)) throw new TypeError('Illegal invocation');
	if (
		keyframes !== null &&
		keyframes !== undefined &&
		typeof keyframes !== 'object' &&
		typeof keyframes !== 'function'
	) {
		throw new TypeError('keyframes must be an object or null');
	}
	const converted = effectOptionsOf(options, { animation: true });
	const host = hostOf(this.ownerDocument);
	const effect = createEffect({
		target: this,
		keyframes: processKeyframes(keyframes),
		...converted,
		host,
	});
	const timeline = converted.timeline === undefined ? host.timeline : converted.timeline;
	const animation = new Animation(effect, timeline);
	animation.id = converted.id;
	animation.play();
	return animation;
}

/** https://drafts.csswg.org/web-animations-1/#dom-animatable-getanimations */
function getAnimations(this: Element, options: unknown = {}): Animation[] {
	if (!(this instanceof Element)) throw new TypeError('Illegal invocation');
	if (
		options !== null &&
		options !== undefined &&
		typeof options !== 'object' &&
		typeof options !== 'function'
	) {
		throw new TypeError('getAnimations options must be an object');
	}
	// GetAnimationsOptions' members, in lexicographic order.
	const source = (options ?? {}) as { pseudoElement?: unknown; subtree?: unknown };
	const pseudoOption = source.pseudoElement;
	const subtree = Boolean(source.subtree);
	const pseudo =
		pseudoOption === undefined || pseudoOption === null
			? null
			: parsePseudoElement(domString(pseudoOption));
	if (!this.isConnected) return [];
	const host = hostOf(this.ownerDocument);
	if (pseudo === null) return listAnimations(host, { id: styleIdOf(this), subtree });
	// A pseudo-element's animations: those of its originating element's list that target it.
	return listAnimations(host, { id: styleIdOf(this), subtree: true }).filter((animation) => {
		const effect = animation.effect as KeyframeEffect | null;
		return effect?.target === this && effect.pseudoElement === pseudo;
	});
}

function listAnimations(
	host: Host,
	{ id, subtree }: { id: number; subtree: boolean },
): Animation[] {
	// css lists CSS animations as of its last update, so pending style changes go first.
	flushStyle(host);
	return host.api.list(id, { subtree }).map((animation) => animationOf(host, animation));
}

Object.defineProperties(Element.prototype, {
	animate: { value: animate, writable: true, enumerable: true, configurable: true },
	getAnimations: { value: getAnimations, writable: true, enumerable: true, configurable: true },
});

Object.defineProperties(Document.prototype, {
	timeline: {
		get(this: Document) {
			return hostOf(this).timeline;
		},
		enumerable: true,
		configurable: true,
	},
	getAnimations: {
		value(this: Document): Animation[] {
			return listAnimations(hostOf(this), { id: 0, subtree: true });
		},
		writable: true,
		enumerable: true,
		configurable: true,
	},
});

/** https://drafts.csswg.org/web-animations-1/#the-animatable-interface-mixin */
declare module '../dom/element.ts' {
	interface Element {
		animate(
			keyframes: object | null,
			options?:
				| number
				| (Record<string, unknown> & { id?: string; timeline?: AnimationTimeline | null }),
		): Animation;
		getAnimations(options?: { subtree?: boolean; pseudoElement?: string | null }): Animation[];
	}
}

/** https://drafts.csswg.org/web-animations-1/#extensions-to-the-document-interface */
declare module '../dom/document.ts' {
	interface Document {
		readonly timeline: DocumentTimeline;
		getAnimations(): Animation[];
	}
}
