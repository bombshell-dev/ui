import { HTMLElement, ToggleEvent } from '../../dom.ts';
import { setBooleanAttribute } from '../../dom/attributes/reflect.ts';
import { registerSteps } from '../../dom/steps.ts';
import { dispatch } from '../../events/event-target.ts';

export class HTMLDetailsElement extends HTMLElement {
	/** Whether the details show their content, not just their summary. */
	get open(): boolean {
		return this.hasAttributeNS(null, 'open');
	}

	set open(value: boolean) {
		setBooleanAttribute(this, { name: 'open', value });
	}
}

/** The `toggle` each element has queued, kept so that toggling again before it fires updates it. */
const pendingToggles = new WeakMap<HTMLDetailsElement, { oldState: string }>();

/**
 * Opening or closing queues a `toggle`. Toggling back and forth before it fires sends one event, from
 * the first state to the last.
 * https://html.spec.whatwg.org/multipage/interactive-elements.html#queue-a-details-toggle-event-task
 */
function queueToggle(details: HTMLDetailsElement, oldState: string): void {
	if (pendingToggles.has(details)) {
		return;
	}
	pendingToggles.set(details, { oldState });
	setTimeout(() => {
		const pending = pendingToggles.get(details)!;
		pendingToggles.delete(details);
		const newState = details.open ? 'open' : 'closed';
		dispatch(details, {
			event: new ToggleEvent('toggle', { oldState: pending.oldState, newState }),
			isTrusted: true,
		});
	}, 0);
}

registerSteps({
	attributeChanged(element, { name, toggled }) {
		if (element instanceof HTMLDetailsElement && name === 'open' && toggled) {
			queueToggle(element, element.open ? 'closed' : 'open');
		}
	},
});
