/* oxlint-disable bombshell-dev/no-generic-error -- Web IDL requires TypeError for invalid arguments. */
/* oxlint-disable bombshell-dev/exported-function-async -- mutation observers are notified from a microtask. */

import type { Node } from '../dom.ts';

export interface MutationObserverInit {
	childList?: boolean;
	attributes?: boolean;
	characterData?: boolean;
	subtree?: boolean;
	attributeOldValue?: boolean;
	characterDataOldValue?: boolean;
	attributeFilter?: string[];
}

export type MutationCallback = (records: MutationRecord[], observer: MutationObserver) => void;

type MutationType = 'attributes' | 'characterData' | 'childList';

interface MutationRecordInit {
	type: MutationType;
	target: Node;
	addedNodes?: Node[];
	removedNodes?: Node[];
	previousSibling?: Node | null;
	nextSibling?: Node | null;
	attributeName?: string | null;
	attributeNamespace?: string | null;
	oldValue?: string | null;
}

/** A change to the tree that a MutationObserver was observing. */
export class MutationRecord {
	readonly type: MutationType;
	readonly target: Node;
	readonly addedNodes: readonly Node[];
	readonly removedNodes: readonly Node[];
	readonly previousSibling: Node | null;
	readonly nextSibling: Node | null;
	readonly attributeName: string | null;
	readonly attributeNamespace: string | null;
	readonly oldValue: string | null;

	/** @internal Records are created by the DOM, not by script. */
	constructor(init: MutationRecordInit) {
		this.type = init.type;
		this.target = init.target;
		this.addedNodes = Object.freeze([...(init.addedNodes ?? [])]);
		this.removedNodes = Object.freeze([...(init.removedNodes ?? [])]);
		this.previousSibling = init.previousSibling ?? null;
		this.nextSibling = init.nextSibling ?? null;
		this.attributeName = init.attributeName ?? null;
		this.attributeNamespace = init.attributeNamespace ?? null;
		this.oldValue = init.oldValue ?? null;
	}
}

type Enqueue = (record: MutationRecord) => void;

interface Registration {
	enqueue: Enqueue;
	options: Required<Omit<MutationObserverInit, 'attributeFilter'>> & { attributeFilter?: string[] };
}

const registrations = new WeakMap<Node, Registration[]>();
/** How many registrations exist, so DOM changes skip building records while nothing observes. */
let registered = 0;
let pending = new Set<() => void>();

/** Watches a subtree and reports its changes in a microtask, batched per observer. */
export class MutationObserver {
	readonly #callback: MutationCallback;
	#records: MutationRecord[] = [];
	readonly #observedNodes = new Set<Node>();

	constructor(callback: MutationCallback) {
		if (typeof callback !== 'function') {
			throw new TypeError('MutationObserver requires a callback');
		}
		this.#callback = callback;
	}

	readonly #enqueue = (record: MutationRecord): void => {
		this.#records.push(record);
		schedule(this.#deliver);
	};

	readonly #deliver = (): void => {
		const records = this.takeRecords();
		if (records.length) this.#callback(records, this);
	};

	observe(target: Node, options: MutationObserverInit = {}): void {
		let { attributes, characterData } = options;
		const { childList = false, subtree = false, attributeFilter } = options;
		const { attributeOldValue, characterDataOldValue } = options;
		if (
			attributes === undefined &&
			(attributeOldValue !== undefined || attributeFilter !== undefined)
		) {
			attributes = true;
		}
		if (characterData === undefined && characterDataOldValue !== undefined) {
			characterData = true;
		}
		if (!childList && !attributes && !characterData) {
			throw new TypeError('observe() needs childList, attributes, or characterData');
		}
		if (attributeOldValue && !attributes) {
			throw new TypeError('attributeOldValue needs attributes');
		}
		if (attributeFilter !== undefined && !attributes) {
			throw new TypeError('attributeFilter needs attributes');
		}
		if (characterDataOldValue && !characterData) {
			throw new TypeError('characterDataOldValue needs characterData');
		}
		const registration: Registration = {
			enqueue: this.#enqueue,
			options: {
				childList,
				attributes: !!attributes,
				characterData: !!characterData,
				subtree,
				attributeOldValue: !!attributeOldValue,
				characterDataOldValue: !!characterDataOldValue,
				attributeFilter: attributeFilter?.map(String),
			},
		};
		const list = registrations.get(target) ?? [];
		const existing = list.findIndex((entry) => entry.enqueue === this.#enqueue);
		if (existing >= 0) {
			list[existing] = registration;
		} else {
			list.push(registration);
			registered++;
		}
		registrations.set(target, list);
		this.#observedNodes.add(target);
	}

	disconnect(): void {
		for (const node of this.#observedNodes) {
			const list = registrations.get(node);
			if (list) {
				const remaining = list.filter((entry) => entry.enqueue !== this.#enqueue);
				registered -= list.length - remaining.length;
				registrations.set(node, remaining);
			}
		}
		this.#observedNodes.clear();
		this.#records = [];
	}

	takeRecords(): MutationRecord[] {
		const records = this.#records;
		this.#records = [];
		return records;
	}
}

let suppressed = 0;

/** Run `fn` without queueing records, for DOM operations that queue one combined record themselves. */
export function withoutMutationRecords<T>(fn: () => T): T {
	suppressed++;
	try {
		return fn();
	} finally {
		suppressed--;
	}
}

/** Queue a mutation record for every observer interested in `target`: https://dom.spec.whatwg.org/#queue-a-mutation-record */
export function queueMutationRecord(init: MutationRecordInit): void {
	if (suppressed > 0 || registered === 0) {
		return;
	}
	const interested = new Map<Enqueue, string | null>();
	for (let node: Node | null = init.target; node; node = node.parentNode) {
		for (const { enqueue, options } of registrations.get(node) ?? []) {
			if (node !== init.target && !options.subtree) continue;
			if (init.type === 'attributes') {
				if (!options.attributes) continue;
				if (
					options.attributeFilter &&
					(init.attributeNamespace !== null ||
						!options.attributeFilter.includes(init.attributeName ?? ''))
				) {
					continue;
				}
			}
			if (init.type === 'characterData' && !options.characterData) continue;
			if (init.type === 'childList' && !options.childList) continue;
			const wantsOldValue =
				(init.type === 'attributes' && options.attributeOldValue) ||
				(init.type === 'characterData' && options.characterDataOldValue);
			if (!interested.has(enqueue) || wantsOldValue) {
				interested.set(enqueue, wantsOldValue ? (init.oldValue ?? null) : null);
			}
		}
	}
	for (const [enqueue, oldValue] of interested) {
		enqueue(new MutationRecord({ ...init, oldValue }));
	}
}

function schedule(deliver: () => void): void {
	if (pending.size === 0) {
		queueMicrotask(notifyMutationObservers);
	}
	pending.add(deliver);
}

function notifyMutationObservers(): void {
	const batch = pending;
	pending = new Set();
	for (const deliver of batch) {
		try {
			deliver();
		} catch (error) {
			// Report like an event listener would, without stopping the other observers.
			queueMicrotask(() => {
				throw error;
			});
		}
	}
}
