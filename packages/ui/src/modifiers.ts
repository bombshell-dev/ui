interface Modifiers {
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
}

/** The modifier state keyboard and mouse events share: https://w3c.github.io/uievents/#dom-mouseevent-getmodifierstate */
export function getModifierState(event: Modifiers, key: string): boolean {
	switch (key) {
		case 'Alt':
			return event.altKey;
		case 'Control':
			return event.ctrlKey;
		case 'Meta':
			return event.metaKey;
		case 'Shift':
			return event.shiftKey;
		default:
			return false;
	}
}
