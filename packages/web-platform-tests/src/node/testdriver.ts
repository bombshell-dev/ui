import type { WPTKeyboardEvent } from '../config.ts';

class TestDriverError extends Error {}

interface Key {
	key: string;
	code?: string;
	location: number;
	shifted?: string;
	needsShift?: boolean;
}

type KeyAction = { type: 'keyDown' | 'keyUp'; key: Key };
type Action = { type: 'pause'; duration: number } | KeyAction;

interface Source {
	id: string | symbol;
	type: 'key' | 'none';
	actions: Action[];
}

interface SourceState {
	type: Source['type'];
	pressed: Map<string, Key>;
}

/** Connect upstream testdriver keyboard input to the consumer's native dispatcher. */
export function installTestDriver(
	scope: Record<string, unknown>,
	{
		dispatch,
		isFocusable,
		withoutLayout,
	}: {
		dispatch: (event: WPTKeyboardEvent) => void;
		isFocusable?: (element: unknown) => boolean;
		withoutLayout?: boolean;
	},
): void {
	const internal = record(scope.test_driver_internal);
	const states = new Map<Source['id'], SourceState>();
	let queue = Promise.resolve();

	function enqueue(operation: () => Promise<void>): Promise<void> {
		const result = queue.then(operation);
		queue = result.catch(() => {});
		return result;
	}

	function focusTarget(element: unknown): void {
		const target = record(element);
		const document = record(scope.document);
		if (target.ownerDocument !== document || target.nodeType !== 1 || !target.isConnected) {
			throw new TestDriverError('testdriver focus requires an element in the current document');
		}
		if (!isFocusable) {
			throw new TestDriverError('testdriver focus requires WPTConfig.isFocusable');
		}
		if (
			typeof target.focus !== 'function' ||
			(document.body !== element && !isFocusable(element))
		) {
			throw new TestDriverError('testdriver focus target is not keyboard-interactable');
		}
		if (document.activeElement !== element) {
			target.focus();
		}
	}

	function dispatchKey(state: SourceState, action: KeyAction): void {
		const { key } = action;
		const alreadyPressed = state.pressed.has(key.key);
		if (action.type === 'keyUp' && !alreadyPressed) {
			return;
		}
		if (action.type === 'keyDown') {
			state.pressed.set(key.key, key);
		} else {
			state.pressed.delete(key.key);
		}
		const modifiers = modifierState(states.values());
		dispatch({
			type: action.type === 'keyDown' ? 'keydown' : 'keyup',
			key: modifiers.shiftKey ? (key.shifted ?? key.key) : key.key,
			code: key.code,
			location: key.location,
			repeat: action.type === 'keyDown' && alreadyPressed,
			...modifiers,
		});
	}

	async function dispatchActions(sources: Source[]): Promise<void> {
		for (const source of sources) {
			const existing = states.get(source.id);
			if (existing && existing.type !== source.type) {
				throw new TestDriverError(`testdriver input source ${String(source.id)} changed type`);
			}
		}
		for (const source of sources) {
			if (!states.has(source.id)) {
				states.set(source.id, { type: source.type, pressed: new Map() });
			}
		}
		const ticks = Math.max(0, ...sources.map((source) => source.actions.length));
		for (let tick = 0; tick < ticks; tick++) {
			const started = performance.now();
			let duration = 0;
			for (const source of sources) {
				const action = source.actions[tick];
				if (!action) {
					continue;
				}
				if (action.type === 'pause') {
					duration = Math.max(duration, action.duration);
					continue;
				}
				dispatchKey(states.get(source.id)!, action);
			}
			const deadline = started + duration;
			do {
				await new Promise<void>((resolve) =>
					setTimeout(resolve, Math.max(0, Math.ceil(deadline - performance.now()))),
				);
			} while (performance.now() < deadline);
		}
	}

	Object.assign(internal, {
		in_automation: true,
		async action_sequence(actions: unknown, context: unknown = null): Promise<void> {
			if (context !== null) {
				throw new TestDriverError('testdriver action contexts are not supported');
			}
			const sources = parseActions(actions);
			return enqueue(() => dispatchActions(sources));
		},
		async send_keys(element: unknown, text: unknown): Promise<void> {
			const source: Source = { id: Symbol('send_keys'), type: 'key', actions: parseKeys(text) };
			return enqueue(async () => {
				focusTarget(element);
				try {
					await dispatchActions([source]);
				} finally {
					const state = states.get(source.id);
					try {
						if (state) {
							for (const key of state.pressed.values()) {
								dispatchKey(state, { type: 'keyUp', key });
							}
						}
					} finally {
						states.delete(source.id);
					}
				}
			});
		},
	});
	// Until mouse input is connected, clicks supply focus for keyboard fixtures.
	if (scope.test_driver !== undefined) {
		const driver = record(scope.test_driver);
		driver.click = (element: unknown): Promise<void> =>
			enqueue(async () => {
				focusTarget(element);
			});
	}
	if (withoutLayout) {
		installNoLayoutSendKeys(scope);
	}
}

function installNoLayoutSendKeys(scope: Record<string, unknown>): void {
	const driver = record(scope.test_driver);
	const sendKeys = driver.send_keys;
	if (typeof sendKeys !== 'function') {
		throw new TestDriverError('testdriver.send_keys is not available');
	}
	const methods = {
		getClientRects: () => [],
		scrollIntoView: () => {},
	};
	driver.send_keys = (element: unknown, keys: unknown): unknown => {
		if (!element || typeof element !== 'object') {
			return Reflect.apply(sendKeys, driver, [element, keys]);
		}
		const target = element as Record<string, unknown>;
		const installed: string[] = [];
		try {
			for (const [name, method] of Object.entries(methods)) {
				if (!(name in target)) {
					Object.defineProperty(target, name, { value: method, configurable: true });
					installed.push(name);
				}
			}
			return Reflect.apply(sendKeys, driver, [element, keys]);
		} finally {
			for (const name of installed) {
				Reflect.deleteProperty(target, name);
			}
		}
	};
}

function parseKeys(value: unknown): Action[] {
	if (typeof value !== 'string') {
		throw new TestDriverError('testdriver send_keys requires a string');
	}
	const actions: Action[] = [];
	const modifiers = new Map<string, Key>();
	let automaticShift = false;
	const shift = resolveKey('\uE008');
	const releaseModifiers = (): void => {
		for (const raw of [...modifiers.keys()].toSorted()) {
			actions.push({ type: 'keyUp', key: modifiers.get(raw)! });
		}
		modifiers.clear();
		automaticShift = false;
	};
	for (const { segment } of new Intl.Segmenter().segment(value)) {
		if (segment === '\uE000') {
			releaseModifiers();
			continue;
		}
		if ([...segment].length !== 1 || !keys.has(segment)) {
			throw new TestDriverError('testdriver send_keys composition input is not supported');
		}
		const key = resolveKey(segment);
		if (['Alt', 'Control', 'Meta', 'Shift'].includes(key.key)) {
			actions.push({ type: 'keyDown', key });
			modifiers.set(segment, key);
			if (key.key === 'Shift') {
				automaticShift = false;
			}
			continue;
		}
		if (automaticShift && !key.needsShift) {
			actions.push({ type: 'keyUp', key: shift });
			modifiers.delete('\uE008');
			automaticShift = false;
		}
		if (key.needsShift && ![...modifiers.values()].some((modifier) => modifier.key === 'Shift')) {
			actions.push({ type: 'keyDown', key: shift });
			modifiers.set('\uE008', shift);
			automaticShift = true;
		}
		actions.push({ type: 'keyDown', key }, { type: 'keyUp', key });
	}
	releaseModifiers();
	return actions;
}

function parseActions(value: unknown): Source[] {
	if (!Array.isArray(value)) throw new TestDriverError('testdriver actions must be an array');
	const ids = new Set<string>();
	return value.map((item: unknown): Source => {
		const source = record(item);
		if (source.type !== 'key' && source.type !== 'none') {
			throw new TestDriverError(`Unsupported testdriver input source: ${String(source.type)}`);
		}
		if (typeof source.id !== 'string' || ids.has(source.id)) {
			throw new TestDriverError('testdriver input sources must have unique string ids');
		}
		ids.add(source.id);
		if (!Array.isArray(source.actions)) {
			throw new TestDriverError('testdriver source actions must be an array');
		}
		return {
			id: source.id,
			type: source.type,
			actions: source.actions.map((actionItem: unknown): Action => {
				const action = record(actionItem);
				if (action.type === 'pause') {
					const duration = action.duration === undefined ? 0 : action.duration;
					if (typeof duration !== 'number' || !Number.isSafeInteger(duration) || duration < 0) {
						throw new TestDriverError('testdriver pause duration must be a nonnegative integer');
					}
					return { type: 'pause', duration };
				}
				if (source.type !== 'key' || (action.type !== 'keyDown' && action.type !== 'keyUp')) {
					throw new TestDriverError(`Unsupported testdriver action: ${String(action.type)}`);
				}
				return { type: action.type, key: resolveKey(action.value) };
			}),
		};
	});
}

function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new TestDriverError('testdriver requires an object');
	}
	return value as Record<string, unknown>;
}

function modifierState(
	states: Iterable<SourceState>,
): Required<Pick<WPTKeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>> {
	const pressed = new Set([...states].flatMap((state) => [...state.pressed.keys()]));
	return {
		altKey: pressed.has('Alt'),
		ctrlKey: pressed.has('Control'),
		metaKey: pressed.has('Meta'),
		shiftKey: pressed.has('Shift'),
	};
}

function resolveKey(value: unknown): Key {
	if (typeof value !== 'string' || [...value].length !== 1) {
		throw new TestDriverError('testdriver key actions require a single Unicode code point');
	}
	const mapped = keys.get(value);
	if (mapped) return mapped;
	if (/[\p{Cc}\p{Cs}\uE000-\uE05D]/u.test(value)) {
		throw new TestDriverError(`Unsupported testdriver key: ${JSON.stringify(value)}`);
	}
	return { key: value, location: 0 };
}

// WebDriver key values and the conventional US keyboard used by its Actions API.
// https://www.w3.org/TR/webdriver2/#keyboard-actions
const keys = new Map<string, Key>();

for (const [raw, key, code, location = 0] of [
	['\uE000', 'Unidentified', undefined],
	['\uE001', 'Cancel', undefined],
	['\uE002', 'Help', 'Help'],
	['\uE003', 'Backspace', 'Backspace'],
	['\uE004', 'Tab', 'Tab'],
	['\uE005', 'Clear', undefined],
	['\uE006', 'Enter', 'Enter'],
	['\uE007', 'Enter', 'NumpadEnter', 1],
	['\uE008', 'Shift', 'ShiftLeft', 1],
	['\uE009', 'Control', 'ControlLeft', 1],
	['\uE00A', 'Alt', 'AltLeft', 1],
	['\uE00B', 'Pause', 'Pause'],
	['\uE00C', 'Escape', 'Escape'],
	['\uE00D', ' ', 'Space'],
	['\uE00E', 'PageUp', 'PageUp'],
	['\uE00F', 'PageDown', 'PageDown'],
	['\uE010', 'End', 'End'],
	['\uE011', 'Home', 'Home'],
	['\uE012', 'ArrowLeft', 'ArrowLeft'],
	['\uE013', 'ArrowUp', 'ArrowUp'],
	['\uE014', 'ArrowRight', 'ArrowRight'],
	['\uE015', 'ArrowDown', 'ArrowDown'],
	['\uE016', 'Insert', 'Insert'],
	['\uE017', 'Delete', 'Delete'],
	['\uE018', ';', undefined],
	['\uE019', '=', 'NumpadEqual', 3],
	['\uE024', '*', 'NumpadMultiply', 3],
	['\uE025', '+', 'NumpadAdd', 3],
	['\uE026', ',', 'NumpadComma', 3],
	['\uE027', '-', 'NumpadSubtract', 3],
	['\uE028', '.', 'NumpadDecimal', 3],
	['\uE029', '/', 'NumpadDivide', 3],
	['\uE03D', 'Meta', 'MetaLeft', 1],
	['\uE040', 'ZenkakuHankaku', undefined],
	['\uE050', 'Shift', 'ShiftRight', 2],
	['\uE051', 'Control', 'ControlRight', 2],
	['\uE052', 'Alt', 'AltRight', 2],
	['\uE053', 'Meta', 'MetaRight', 2],
	['\uE054', 'PageUp', 'Numpad9', 3],
	['\uE055', 'PageDown', 'Numpad3', 3],
	['\uE056', 'End', 'Numpad1', 3],
	['\uE057', 'Home', 'Numpad7', 3],
	['\uE058', 'ArrowLeft', 'Numpad4', 3],
	['\uE059', 'ArrowUp', 'Numpad8', 3],
	['\uE05A', 'ArrowRight', 'Numpad6', 3],
	['\uE05B', 'ArrowDown', 'Numpad2', 3],
	['\uE05C', 'Insert', 'Numpad0', 3],
	['\uE05D', 'Delete', 'NumpadDecimal', 3],
] as const) {
	keys.set(raw, { key, code, location });
}

for (let index = 0; index < 12; index++) {
	const key = `F${index + 1}`;
	keys.set(String.fromCodePoint(0xe031 + index), { key, code: key, location: 0 });
}
for (let digit = 0; digit < 10; digit++) {
	keys.set(String.fromCodePoint(0xe01a + digit), {
		key: String(digit),
		code: `Numpad${digit}`,
		location: 3,
	});
}
for (const key of 'abcdefghijklmnopqrstuvwxyz') {
	const shifted = key.toUpperCase();
	const code = `Key${shifted}`;
	keys.set(key, { key, code, location: 0, shifted });
	keys.set(shifted, { key: shifted, code, location: 0, needsShift: key !== shifted });
}
for (const [key, shifted, code] of [
	['`', '~', 'Backquote'],
	['\\', '|', 'Backslash'],
	['[', '{', 'BracketLeft'],
	[']', '}', 'BracketRight'],
	[',', '<', 'Comma'],
	['.', '>', 'Period'],
	['/', '?', 'Slash'],
	[';', ':', 'Semicolon'],
	["'", '"', 'Quote'],
	['-', '_', 'Minus'],
	['=', '+', 'Equal'],
	['0', ')', 'Digit0'],
	['1', '!', 'Digit1'],
	['2', '@', 'Digit2'],
	['3', '#', 'Digit3'],
	['4', '$', 'Digit4'],
	['5', '%', 'Digit5'],
	['6', '^', 'Digit6'],
	['7', '&', 'Digit7'],
	['8', '*', 'Digit8'],
	['9', '(', 'Digit9'],
	[' ', ' ', 'Space'],
] as const) {
	keys.set(key, { key, code, location: 0, shifted });
	keys.set(shifted, { key: shifted, code, location: 0, needsShift: key !== shifted });
}
