import { useSignal, useSignalEffect, type Signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Element } from '@clack/ui';
import { useActiveElement, useDocumentEvent, useWindow } from '../hooks.ts';
import { Field } from './field.tsx';

/**
 * The accents to pick from, by name. app.css gives each its `accent-color` (`[data-accent=…]`), and the root
 * transitions between them. `auto` takes away the root's `data-accent`, leaving the stylesheet's own accent.
 */
export const ACCENTS = ['auto', 'blue', 'magenta', 'red', 'yellow', 'green'] as const;

export type Accent = (typeof ACCENTS)[number];

/**
 * The root's accent, which `t` lets you pick from a row of swatches whenever focus isn't in a text field,
 * where `t` types. The arrows pick, live; Enter keeps the pick, and Escape puts the old accent back.
 */
export function AccentPicker() {
	const window = useWindow();
	const accent = useSignal<Accent>('auto');
	const open = useSignal(false);
	const active = useActiveElement();

	// The root carries the accent, so every control and `AccentColor` follows it.
	useSignalEffect(() => {
		const root = window.document.documentElement;
		if (accent.value === 'auto') {
			root?.removeAttribute('data-accent');
		} else {
			root?.setAttribute('data-accent', accent.value);
		}
	});

	useDocumentEvent<KeyboardEvent>('keydown', (event) => {
		if (
			event.key === 't' &&
			// The picker's own `t`, which closes it, has already been handled.
			!event.defaultPrevented &&
			!open.peek() &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.altKey &&
			!isTextField(active.peek())
		) {
			event.preventDefault();
			open.value = true;
		}
	});

	return open.value ? <Swatches accent={accent} onClose={() => (open.value = false)} /> : null;
}

/** The swatches, focused while open so the arrows move between them. */
function Swatches({ accent, onClose }: { accent: Signal<Accent>; onClose: () => void }) {
	const window = useWindow();
	const row = useRef<HTMLDivElement>(null);
	// What to put back on Escape, and where focus goes once the picker closes.
	const before = useRef({ accent: accent.peek(), focus: window.document.activeElement });

	useLayoutEffect(() => {
		row.current?.focus();
	}, []);

	// Focus goes back where it was before `t`, or nowhere if it was nowhere.
	const close = (keep: boolean): void => {
		if (!keep) {
			accent.value = before.current.accent;
		}
		const previous = before.current.focus;
		if (previous && previous.localName !== 'body' && previous !== window.document.documentElement) {
			(previous as unknown as HTMLElement).focus();
		} else {
			row.current?.blur();
		}
		onClose();
	};

	return (
		<Field label="hue" onLabelClick={() => row.current?.focus()}>
			<div
				ref={row}
				class="swatches"
				tabIndex={-1}
				role="radiogroup"
				data-hints="swatches"
				// Focus leaving the row some other way, by Tab or a click elsewhere, keeps the pick and closes it.
				onFocusOut={onClose}
				onKeyDown={(event) => {
					const step = (by: number): Accent =>
						ACCENTS[(ACCENTS.indexOf(accent.value) + by + ACCENTS.length) % ACCENTS.length]!;
					switch (event.key) {
						case 'ArrowLeft':
							accent.value = step(-1);
							break;
						case 'ArrowRight':
							accent.value = step(1);
							break;
						case 'Enter':
						case 't':
							close(true);
							break;
						case 'Escape':
							close(false);
							break;
						default:
							return;
					}
					event.preventDefault();
				}}
			>
				{ACCENTS.map((option) => (
					<span
						key={option}
						class="swatch"
						role="radio"
						data-accent={option}
						aria-checked={option === accent.value ? 'true' : 'false'}
						onClick={() => {
							accent.value = option;
						}}
					/>
				))}
			</div>
		</Field>
	);
}

/** Whether `element` takes typed text, so that `t` types there rather than opening the picker. */
function isTextField(element: Element | null): boolean {
	if (element?.localName === 'textarea') {
		return true;
	}
	if (element?.localName !== 'input') {
		return false;
	}
	const type = element.getAttribute('type') ?? 'text';
	return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(type);
}
