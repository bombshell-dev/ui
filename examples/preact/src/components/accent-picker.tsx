import { useSignal } from '@preact/signals';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import type { Element } from '@clack/ui';
import { useActiveElement, useDocumentEvent, useWindow } from '../hooks.ts';
import { Field } from './field.tsx';

/**
 * The accents to pick from, by name. Each is a radio button, and app.css sets the root's `accent-color` from the
 * checked one (`:root:has(…:checked)`), so the pick lives in the radios and the stylesheet alone. `auto` leaves the
 * stylesheet's own accent.
 */
export const ACCENTS = ['auto', 'blue', 'magenta', 'red', 'yellow', 'green'] as const;

export type Accent = (typeof ACCENTS)[number];

/**
 * The root's accent, which `t` lets you pick from a row of swatches whenever focus isn't in a text field, where
 * `t` types. The swatches are a radio group, so the arrows pick, live; Enter keeps the pick, and Escape puts the
 * old accent back. The row stays in the document while it's hidden, as the stylesheet reads the pick from it.
 */
export function AccentPicker() {
	const window = useWindow();
	const id = useId();
	const open = useSignal(false);
	const picked = useSignal<Accent>('auto');
	const active = useActiveElement();
	const row = useRef<HTMLDivElement>(null);
	// What to put back on Escape, and where focus goes once the picker closes.
	const before = useRef<{ accent: Accent; focus: Element | null }>({ accent: 'auto', focus: null });
	const swatch = (accent: Accent): HTMLInputElement | null | undefined =>
		row.current?.querySelector<HTMLInputElement>(`[value=${accent}]`);

	useDocumentEvent<KeyboardEvent>('keydown', (event) => {
		if (
			event.key === 't' &&
			// The picker's own `t`, which closes it, has already been handled.
			!event.defaultPrevented &&
			!open.peek() &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.altKey &&
			// `t` types into a field that takes text.
			!active.peek()?.matches(':read-write')
		) {
			event.preventDefault();
			before.current = { accent: picked.peek(), focus: window.document.activeElement };
			open.value = true;
		}
	});

	// Focus the picked swatch once the row shows, so the arrows move from it.
	useLayoutEffect(() => {
		if (open.value) {
			swatch(picked.peek())?.focus();
		}
	}, [open.value]);

	// Focus goes back where it was before `t`, or nowhere if it was nowhere.
	const close = (keep: boolean): void => {
		if (!keep) {
			const old = swatch(before.current.accent);
			if (old) {
				old.checked = true;
			}
			picked.value = before.current.accent;
		}
		open.value = false;
		const previous = before.current.focus;
		if (previous && previous.localName !== 'body' && previous !== window.document.documentElement) {
			(previous as unknown as HTMLElement).focus();
		} else {
			(window.document.activeElement as unknown as HTMLElement | null)?.blur();
		}
	};

	return (
		<div hidden={!open.value}>
			<Field label="hue" for={`${id}-${picked.value}`}>
				<div
					ref={row}
					class="swatches"
					role="radiogroup"
					aria-label="hue"
					// A press on the row between swatches would take focus from them, as the row isn't focusable.
					onMouseDown={(event) => {
						if (event.target === row.current) {
							event.preventDefault();
						}
					}}
					// Focus leaving the row some other way, by Tab or a click elsewhere, keeps the pick and closes it.
					onFocusOut={(event) => {
						const next = event.relatedTarget as Node | null;
						if (open.peek() && !(next && row.current?.contains(next))) {
							open.value = false;
						}
					}}
					onKeyDown={(event) => {
						switch (event.key) {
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
						<input
							key={option}
							type="radio"
							id={`${id}-${option}`}
							class="swatch"
							name="accent"
							value={option}
							data-hints="swatches"
							defaultChecked={option === 'auto'}
							onChange={() => (picked.value = option)}
						/>
					))}
				</div>
			</Field>
		</div>
	);
}
